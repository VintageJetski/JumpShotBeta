/**
 * Prediction Logger Service
 * 
 * Stores predictions from both formula and ML predictors for future validation.
 * Enables calibration analysis and accuracy tracking over time.
 */

import { db } from './db.js';
import { predictionLogs, InsertPredictionLog, PredictionLog } from '@shared/schema.js';
import { eq, desc, and, isNull, isNotNull, sql } from 'drizzle-orm';

/**
 * Confidence shaping function - compresses extreme probabilities
 * Implements soft ceiling around 65-70% as recommended by calibration analysis
 * 
 * Uses a sigmoid-like compression that:
 * - Leaves probabilities near 50% mostly unchanged
 * - Progressively compresses as probabilities approach extremes
 * - Caps effective probability at ~70% for high-confidence predictions
 */
export function shapeConfidence(probability: number, maxConfidence: number = 0.70): number {
  if (probability < 0 || probability > 1) {
    throw new Error(`Probability must be between 0 and 1, got ${probability}`);
  }
  
  // Don't shape probabilities near 50% - they're already uncertain
  const distanceFromCenter = Math.abs(probability - 0.5);
  
  if (distanceFromCenter < 0.1) {
    return probability; // Leave 40-60% range unchanged
  }
  
  // Apply soft compression for probabilities outside the center
  // Formula: compressed = 0.5 + sign * min(distanceFromCenter, maxDistance) * scaleFactor
  const sign = probability > 0.5 ? 1 : -1;
  const maxDistance = maxConfidence - 0.5; // 0.20 for 70% max
  
  // Use tanh-like compression: rapid approach to limit, then plateau
  const compressionFactor = 0.8; // How aggressively to compress
  const compressedDistance = maxDistance * Math.tanh(distanceFromCenter / maxDistance * compressionFactor);
  
  return 0.5 + sign * Math.min(compressedDistance, maxDistance);
}

export interface PredictionInput {
  team1Name: string;
  team2Name: string;
  mapName?: string;
  matchDate?: Date;
  matchId?: string;
  
  // Formula predictor results
  formulaTeam1Prob?: number;
  formulaConfidence?: number;
  
  // ML predictor results  
  mlTeam1Prob?: number;
  
  // Market odds
  marketTeam1Odds?: number;
  marketTeam2Odds?: number;
  
  // Metadata
  eventName?: string;
  matchFormat?: 'bo1' | 'bo3' | 'bo5';
  notes?: string;
}

export interface CalibrationStats {
  totalPredictions: number;
  verifiedPredictions: number;
  pendingPredictions: number;
  
  // Accuracy metrics by predictor
  formulaAccuracy?: number;
  mlAccuracy?: number;
  shapedAccuracy?: number;
  marketAccuracy?: number;
  
  // Brier scores (lower is better)
  formulaBrier?: number;
  mlBrier?: number;
  shapedBrier?: number;
  
  // Calibration buckets
  calibrationBuckets: Array<{
    bucket: number; // 0, 10, 20, ... 100
    avgPredicted: number;
    actualWinRate: number;
    count: number;
  }>;
}

class PredictionLogger {
  /**
   * Log a new prediction
   */
  async logPrediction(input: PredictionInput): Promise<PredictionLog> {
    // Calculate shaped probabilities
    let shapedTeam1Prob: number | undefined;
    let shapedTeam2Prob: number | undefined;
    
    // Use formula prediction as primary for shaping, fallback to ML
    const primaryProb = input.formulaTeam1Prob ?? input.mlTeam1Prob;
    
    if (primaryProb !== undefined) {
      shapedTeam1Prob = shapeConfidence(primaryProb);
      shapedTeam2Prob = shapeConfidence(1 - primaryProb);
    }
    
    const insertData: InsertPredictionLog = {
      matchId: input.matchId,
      team1Name: input.team1Name,
      team2Name: input.team2Name,
      mapName: input.mapName,
      matchDate: input.matchDate,
      
      formulaTeam1Prob: input.formulaTeam1Prob,
      formulaTeam2Prob: input.formulaTeam1Prob !== undefined ? 1 - input.formulaTeam1Prob : undefined,
      formulaConfidence: input.formulaConfidence,
      
      mlTeam1Prob: input.mlTeam1Prob,
      mlTeam2Prob: input.mlTeam1Prob !== undefined ? 1 - input.mlTeam1Prob : undefined,
      
      shapedTeam1Prob,
      shapedTeam2Prob,
      
      marketTeam1Odds: input.marketTeam1Odds,
      marketTeam2Odds: input.marketTeam2Odds,
      
      eventName: input.eventName,
      matchFormat: input.matchFormat,
      notes: input.notes,
      verified: false,
    };
    
    const [result] = await db.insert(predictionLogs).values(insertData).returning();
    
    console.log(`📝 Logged prediction: ${input.team1Name} vs ${input.team2Name}`);
    console.log(`   Formula: ${input.formulaTeam1Prob?.toFixed(3) ?? 'N/A'}`);
    console.log(`   ML: ${input.mlTeam1Prob?.toFixed(3) ?? 'N/A'}`);
    console.log(`   Shaped: ${shapedTeam1Prob?.toFixed(3) ?? 'N/A'}`);
    
    return result;
  }
  
  /**
   * Record the actual outcome of a match
   */
  async verifyPrediction(
    predictionId: number,
    actualWinner: 'team1' | 'team2',
    team1Score?: number,
    team2Score?: number
  ): Promise<PredictionLog | null> {
    const [result] = await db
      .update(predictionLogs)
      .set({
        actualWinner,
        team1Score,
        team2Score,
        verified: true,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(predictionLogs.id, predictionId))
      .returning();
    
    if (result) {
      console.log(`✅ Verified prediction #${predictionId}: ${actualWinner} won`);
    }
    
    return result || null;
  }
  
  /**
   * Get all predictions (with pagination)
   */
  async getPredictions(options: {
    limit?: number;
    offset?: number;
    verifiedOnly?: boolean;
    pendingOnly?: boolean;
  } = {}): Promise<PredictionLog[]> {
    const { limit = 50, offset = 0, verifiedOnly = false, pendingOnly = false } = options;
    
    let query = db.select().from(predictionLogs);
    
    if (verifiedOnly) {
      query = query.where(eq(predictionLogs.verified, true)) as typeof query;
    } else if (pendingOnly) {
      query = query.where(eq(predictionLogs.verified, false)) as typeof query;
    }
    
    const results = await query
      .orderBy(desc(predictionLogs.predictionDate))
      .limit(limit)
      .offset(offset);
    
    return results;
  }
  
  /**
   * Validate a prediction has valid probability data (guards against malformed rows)
   */
  private isValidPrediction(p: PredictionLog): boolean {
    // Check that if probabilities exist, they're within valid range
    if (p.formulaTeam1Prob !== null && (p.formulaTeam1Prob < 0 || p.formulaTeam1Prob > 1)) {
      console.warn(`⚠️ Invalid formulaTeam1Prob for prediction #${p.id}: ${p.formulaTeam1Prob}`);
      return false;
    }
    if (p.mlTeam1Prob !== null && (p.mlTeam1Prob < 0 || p.mlTeam1Prob > 1)) {
      console.warn(`⚠️ Invalid mlTeam1Prob for prediction #${p.id}: ${p.mlTeam1Prob}`);
      return false;
    }
    if (p.shapedTeam1Prob !== null && (p.shapedTeam1Prob < 0 || p.shapedTeam1Prob > 1)) {
      console.warn(`⚠️ Invalid shapedTeam1Prob for prediction #${p.id}: ${p.shapedTeam1Prob}`);
      return false;
    }
    // Check verified predictions have valid winner
    if (p.verified && !['team1', 'team2'].includes(p.actualWinner ?? '')) {
      console.warn(`⚠️ Invalid actualWinner for verified prediction #${p.id}: ${p.actualWinner}`);
      return false;
    }
    return true;
  }

  /**
   * Calculate calibration statistics from verified predictions
   */
  async getCalibrationStats(): Promise<CalibrationStats> {
    const allPredictions = await db.select().from(predictionLogs);
    
    // Filter out invalid rows to prevent calibration poisoning
    const validPredictions = allPredictions.filter(p => this.isValidPrediction(p));
    const invalidCount = allPredictions.length - validPredictions.length;
    if (invalidCount > 0) {
      console.warn(`⚠️ Skipped ${invalidCount} invalid predictions in calibration stats`);
    }
    
    const verifiedPredictions = validPredictions.filter(p => p.verified);
    const pendingPredictions = validPredictions.filter(p => !p.verified);
    
    // Calculate accuracy for each predictor
    const calculateAccuracy = (
      getPredictedWinner: (p: PredictionLog) => 'team1' | 'team2' | null
    ): number | undefined => {
      const applicable = verifiedPredictions.filter(p => getPredictedWinner(p) !== null);
      if (applicable.length === 0) return undefined;
      
      const correct = applicable.filter(p => getPredictedWinner(p) === p.actualWinner);
      return correct.length / applicable.length;
    };
    
    // Calculate Brier score
    const calculateBrier = (
      getProb: (p: PredictionLog) => number | null
    ): number | undefined => {
      const applicable = verifiedPredictions.filter(p => getProb(p) !== null);
      if (applicable.length === 0) return undefined;
      
      const brierSum = applicable.reduce((sum, p) => {
        const prob = getProb(p)!;
        const actual = p.actualWinner === 'team1' ? 1 : 0;
        return sum + Math.pow(prob - actual, 2);
      }, 0);
      
      return brierSum / applicable.length;
    };
    
    // Formula accuracy: predicted winner is team with higher formula prob
    const formulaAccuracy = calculateAccuracy(p => {
      if (p.formulaTeam1Prob === null) return null;
      return p.formulaTeam1Prob! >= 0.5 ? 'team1' : 'team2';
    });
    
    // ML accuracy
    const mlAccuracy = calculateAccuracy(p => {
      if (p.mlTeam1Prob === null) return null;
      return p.mlTeam1Prob! >= 0.5 ? 'team1' : 'team2';
    });
    
    // Shaped accuracy
    const shapedAccuracy = calculateAccuracy(p => {
      if (p.shapedTeam1Prob === null) return null;
      return p.shapedTeam1Prob! >= 0.5 ? 'team1' : 'team2';
    });
    
    // Market accuracy
    const marketAccuracy = calculateAccuracy(p => {
      if (p.marketTeam1Odds === null || p.marketTeam2Odds === null) return null;
      // Lower odds = higher implied probability = favorite
      return p.marketTeam1Odds! <= p.marketTeam2Odds! ? 'team1' : 'team2';
    });
    
    // Brier scores
    const formulaBrier = calculateBrier(p => p.formulaTeam1Prob);
    const mlBrier = calculateBrier(p => p.mlTeam1Prob);
    const shapedBrier = calculateBrier(p => p.shapedTeam1Prob);
    
    // Calculate calibration buckets (using formula predictions)
    const buckets: Map<number, { predicted: number[]; actual: number[] }> = new Map();
    for (let i = 0; i <= 100; i += 10) {
      buckets.set(i, { predicted: [], actual: [] });
    }
    
    verifiedPredictions.forEach(p => {
      if (p.formulaTeam1Prob === null) return;
      
      const prob = p.formulaTeam1Prob!;
      const bucket = Math.round(prob * 10) * 10; // Round to nearest 10
      const clampedBucket = Math.min(100, Math.max(0, bucket));
      
      const bucketData = buckets.get(clampedBucket)!;
      bucketData.predicted.push(prob);
      bucketData.actual.push(p.actualWinner === 'team1' ? 1 : 0);
    });
    
    const calibrationBuckets = Array.from(buckets.entries()).map(([bucket, data]) => ({
      bucket,
      avgPredicted: data.predicted.length > 0 
        ? data.predicted.reduce((a, b) => a + b, 0) / data.predicted.length * 100
        : 0,
      actualWinRate: data.actual.length > 0
        ? data.actual.reduce((a, b) => a + b, 0) / data.actual.length * 100
        : 0,
      count: data.predicted.length,
    }));
    
    return {
      totalPredictions: allPredictions.length,
      verifiedPredictions: verifiedPredictions.length,
      pendingPredictions: pendingPredictions.length,
      formulaAccuracy,
      mlAccuracy,
      shapedAccuracy,
      marketAccuracy,
      formulaBrier,
      mlBrier,
      shapedBrier,
      calibrationBuckets,
    };
  }
  
  /**
   * Get a single prediction by ID
   */
  async getPrediction(id: number): Promise<PredictionLog | null> {
    const [result] = await db
      .select()
      .from(predictionLogs)
      .where(eq(predictionLogs.id, id))
      .limit(1);
    
    return result || null;
  }
  
  /**
   * Delete a prediction
   */
  async deletePrediction(id: number): Promise<boolean> {
    const result = await db
      .delete(predictionLogs)
      .where(eq(predictionLogs.id, id))
      .returning();
    
    return result.length > 0;
  }
}

export const predictionLogger = new PredictionLogger();
