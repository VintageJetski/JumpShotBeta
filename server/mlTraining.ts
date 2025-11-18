import LogisticRegression from 'ml-logistic-regression';
import { Matrix } from 'ml-matrix';
import { promises as fs } from 'fs';
import path from 'path';
import type { TrainingExample } from './datasetBuilder.js';
import { saveModel, type ModelMetadata } from './mlModelCache.js';

export interface NormalizationParams {
  mean: number[];
  std: number[];
  featureCount: number;
}

export interface TrainedModel {
  model: LogisticRegression;
  featureCount: number;
  normalization: NormalizationParams;
  trainedAt: string;
  eventFilter: string;
  performance: ModelPerformance;
}

export interface ModelPerformance {
  accuracy: number;
  brierScore: number;
  logLoss: number;
  rocAuc: number;
  validationSamples: number;
  trainingSamples: number;
}

export interface DataSplit {
  trainX: number[][];
  trainY: number[];
  valX: number[][];
  valY: number[];
  testX: number[][];
  testY: number[];
}

const MODEL_DIR = path.join(process.cwd(), 'ml_models');
const MODEL_PATH = path.join(MODEL_DIR, 'match_predictor.json');

/**
 * CRITICAL: Metadata fields to exclude from numeric feature matrices
 * These are string/non-numeric fields that should NOT be included in ML training/inference
 */
export const METADATA_FIELDS = [
  'team1_name', 
  'team2_name', 
  'map_name', 
  'feature_extraction_date', 
  'missing_features_count'
];

/**
 * CORE FEATURES: Simplified feature set for better generalization with limited data
 * Using only 12 high-signal features instead of 70+ to prevent overfitting
 * 
 * Rationale: With limited training data, fewer high-quality features perform better
 * than many complex/noisy features that cause overfitting.
 */
export const CORE_FEATURES = [
  // Team Baseline (4 features)
  'team1_tir',
  'team2_tir',
  'team1_avg_piv',
  'team2_avg_piv',
  
  // Map Performance (2 features)
  'team1_map_win_rate',
  'team2_map_win_rate',
  
  // Recent Form (2 features)
  'team1_win_rate_last10',
  'team2_win_rate_last10',
  
  // Delta Features - Relative differences (4 features)
  'delta_tir',
  'delta_avg_piv',
  'delta_map_win_rate',
  'delta_win_rate_last10'
];

/**
 * Extract numeric features from a feature vector, using only CORE_FEATURES
 * MUST be used consistently in both training and inference to ensure feature shape matches
 * 
 * SIMPLIFIED: Now extracts only 12 core features instead of 70+ for better generalization
 */
export function extractNumericFeatures(features: Record<string, any>): number[] {
  // Extract only core features in a consistent order
  const numericFeatures = CORE_FEATURES.map(featureName => {
    const value = features[featureName];
    
    // Check if feature exists and is valid
    if (value === undefined || value === null) {
      throw new Error(`Missing core feature: ${featureName}`);
    }
    
    if (typeof value !== 'number' || !isFinite(value)) {
      throw new Error(`Invalid value for core feature ${featureName}: ${value}`);
    }
    
    return value;
  });
  
  return numericFeatures;
}

/**
 * Calculate normalization parameters (mean and std) for each feature
 * Uses training data only to avoid data leakage
 */
export function calculateNormalization(trainX: number[][]): NormalizationParams {
  if (trainX.length === 0) {
    throw new Error('Cannot calculate normalization on empty dataset');
  }
  
  const featureCount = trainX[0].length;
  const mean: number[] = new Array(featureCount).fill(0);
  const std: number[] = new Array(featureCount).fill(0);
  
  // Calculate mean for each feature
  for (let i = 0; i < trainX.length; i++) {
    for (let j = 0; j < featureCount; j++) {
      mean[j] += trainX[i][j];
    }
  }
  for (let j = 0; j < featureCount; j++) {
    mean[j] /= trainX.length;
  }
  
  // Calculate standard deviation for each feature
  for (let i = 0; i < trainX.length; i++) {
    for (let j = 0; j < featureCount; j++) {
      std[j] += Math.pow(trainX[i][j] - mean[j], 2);
    }
  }
  for (let j = 0; j < featureCount; j++) {
    std[j] = Math.sqrt(std[j] / trainX.length);
    // Prevent division by zero for constant features
    if (std[j] === 0) {
      std[j] = 1.0;
    }
  }
  
  console.log(`📊 Normalization params calculated:`);
  console.log(`   Mean range: [${Math.min(...mean).toFixed(4)}, ${Math.max(...mean).toFixed(4)}]`);
  console.log(`   Std range: [${Math.min(...std).toFixed(4)}, ${Math.max(...std).toFixed(4)}]`);
  
  return { mean, std, featureCount };
}

/**
 * Apply z-score normalization to features using pre-calculated parameters
 * Formula: (x - mean) / std
 */
export function normalizeFeatures(
  features: number[][],
  normalization: NormalizationParams
): number[][] {
  if (features.length === 0) return [];
  
  const normalized = features.map(row => {
    return row.map((value, j) => {
      return (value - normalization.mean[j]) / normalization.std[j];
    });
  });
  
  return normalized;
}

/**
 * Apply z-score normalization to a single feature vector
 */
export function normalizeSingleFeature(
  features: number[],
  normalization: NormalizationParams
): number[] {
  // CRITICAL: Validate feature count matches to prevent silent NaN errors
  if (features.length !== normalization.featureCount) {
    throw new Error(
      `Feature count mismatch: Expected ${normalization.featureCount} features ` +
      `(from training), but got ${features.length} features. ` +
      `This indicates schema drift or model/feature extraction version mismatch. ` +
      `Please retrain the model with the current feature extraction logic.`
    );
  }
  
  return features.map((value, j) => {
    return (value - normalization.mean[j]) / normalization.std[j];
  });
}

/**
 * Split dataset into train/validation/test sets with stratification
 * 70% train, 15% validation, 15% test
 */
export function splitDataset(examples: TrainingExample[]): DataSplit {
  console.log(`📊 Splitting ${examples.length} examples into train/val/test sets...`);
  
  // Shuffle examples for random split
  const shuffled = [...examples].sort(() => Math.random() - 0.5);
  
  // Separate by class for stratification
  const class0 = shuffled.filter(ex => ex.label === 0);
  const class1 = shuffled.filter(ex => ex.label === 1);
  
  console.log(`   Class distribution: ${class0.length} losses, ${class1.length} wins`);
  
  // Calculate split indices for each class
  const split = (arr: TrainingExample[]) => {
    const trainSize = Math.floor(arr.length * 0.7);
    const valSize = Math.floor(arr.length * 0.15);
    
    return {
      train: arr.slice(0, trainSize),
      val: arr.slice(trainSize, trainSize + valSize),
      test: arr.slice(trainSize + valSize)
    };
  };
  
  const split0 = split(class0);
  const split1 = split(class1);
  
  // Combine and convert to features/labels using shared helper
  const toArrays = (examples: TrainingExample[]) => {
    const X = examples.map(ex => extractNumericFeatures(ex.features));
    const y = examples.map(ex => ex.label);
    return { X, y };
  };
  
  const train = toArrays([...split0.train, ...split1.train]);
  const val = toArrays([...split0.val, ...split1.val]);
  const test = toArrays([...split0.test, ...split1.test]);
  
  console.log(`   ✅ Split complete: train=${train.y.length}, val=${val.y.length}, test=${test.y.length}`);
  
  return {
    trainX: train.X,
    trainY: train.y,
    valX: val.X,
    valY: val.y,
    testX: test.X,
    testY: test.y
  };
}

/**
 * Hyperparameter tuning configuration
 */
export interface HyperparamConfig {
  learningRate: number;
  numSteps: number;
}

export interface HyperparamSearchResult extends HyperparamConfig {
  performance: ModelPerformance;
}

/**
 * Perform grid search hyperparameter tuning
 * Tests multiple combinations to find optimal parameters
 */
function hyperparameterTuning(
  trainX: number[][],
  trainY: number[],
  valX: number[][],
  valY: number[]
): HyperparamSearchResult {
  console.log('\n🔍 HYPERPARAMETER TUNING (Grid Search)');
  console.log('   Testing combinations of learning rate × iterations...');
  
  // Define hyperparameter grid
  const learningRates = [0.001, 0.005, 0.01];
  const numStepsOptions = [500, 1000, 2000];
  
  let bestConfig: HyperparamSearchResult | null = null;
  let bestScore = Infinity; // Lower log loss is better
  
  for (const learningRate of learningRates) {
    for (const numSteps of numStepsOptions) {
      console.log(`\n   Testing: lr=${learningRate}, steps=${numSteps}`);
      
      // Train model with this configuration
      const model = new LogisticRegression({ learningRate, numSteps });
      const X = new Matrix(trainX);
      const Y = Matrix.columnVector(trainY);
      model.train(X, Y);
      
      // Evaluate on validation set
      const performance = evaluateModel(model, valX, valY, trainY.length);
      
      console.log(`     → LogLoss: ${performance.logLoss.toFixed(4)}, Acc: ${(performance.accuracy * 100).toFixed(1)}%`);
      
      // Track best configuration (using log loss as primary metric)
      if (performance.logLoss < bestScore) {
        bestScore = performance.logLoss;
        bestConfig = { learningRate, numSteps, performance };
        console.log(`     ✨ NEW BEST! (LogLoss: ${bestScore.toFixed(4)})`);
      }
    }
  }
  
  if (!bestConfig) {
    throw new Error('Hyperparameter tuning failed - no valid configuration found');
  }
  
  console.log('\n   ✅ BEST CONFIGURATION:');
  console.log(`      Learning Rate: ${bestConfig.learningRate}`);
  console.log(`      Iterations: ${bestConfig.numSteps}`);
  console.log(`      Log Loss: ${bestConfig.performance.logLoss.toFixed(4)}`);
  console.log(`      Accuracy: ${(bestConfig.performance.accuracy * 100).toFixed(2)}%`);
  
  return bestConfig;
}

/**
 * K-Fold Cross-Validation for robust performance estimation
 */
function kFoldCrossValidation(
  examples: TrainingExample[],
  k: number = 5,
  bestConfig: HyperparamConfig
): { avgLogLoss: number; avgAccuracy: number; std: number } {
  console.log(`\n🔄 K-FOLD CROSS-VALIDATION (k=${k})`);
  console.log(`   Using best hyperparameters: lr=${bestConfig.learningRate}, steps=${bestConfig.numSteps}`);
  
  const foldSize = Math.floor(examples.length / k);
  const scores: number[] = [];
  const accuracies: number[] = [];
  
  for (let i = 0; i < k; i++) {
    console.log(`\n   Fold ${i + 1}/${k}...`);
    
    // Split into train/val for this fold
    const valStart = i * foldSize;
    const valEnd = valStart + foldSize;
    const valExamples = examples.slice(valStart, valEnd);
    const trainExamples = [...examples.slice(0, valStart), ...examples.slice(valEnd)];
    
    // Extract features
    const trainX = trainExamples.map(ex => extractNumericFeatures(ex.features));
    const trainY = trainExamples.map(ex => ex.label);
    const valX = valExamples.map(ex => extractNumericFeatures(ex.features));
    const valY = valExamples.map(ex => ex.label);
    
    // Normalize
    const normalization = calculateNormalization(trainX);
    const trainXNorm = normalizeFeatures(trainX, normalization);
    const valXNorm = normalizeFeatures(valX, normalization);
    
    // Train with best hyperparameters
    const model = new LogisticRegression(bestConfig);
    const X = new Matrix(trainXNorm);
    const Y = Matrix.columnVector(trainY);
    model.train(X, Y);
    
    // Evaluate
    const performance = evaluateModel(model, valXNorm, valY, trainY.length);
    scores.push(performance.logLoss);
    accuracies.push(performance.accuracy);
    
    console.log(`     LogLoss: ${performance.logLoss.toFixed(4)}, Acc: ${(performance.accuracy * 100).toFixed(1)}%`);
  }
  
  const avgLogLoss = scores.reduce((sum, s) => sum + s, 0) / k;
  const avgAccuracy = accuracies.reduce((sum, a) => sum + a, 0) / k;
  const variance = scores.reduce((sum, s) => sum + Math.pow(s - avgLogLoss, 2), 0) / k;
  const std = Math.sqrt(variance);
  
  console.log('\n   ✅ CROSS-VALIDATION RESULTS:');
  console.log(`      Avg Log Loss: ${avgLogLoss.toFixed(4)} ± ${std.toFixed(4)}`);
  console.log(`      Avg Accuracy: ${(avgAccuracy * 100).toFixed(2)}%`);
  
  return { avgLogLoss, avgAccuracy, std };
}

/**
 * Train logistic regression model on match prediction data
 * WITH HYPERPARAMETER TUNING, CROSS-VALIDATION, AND FEATURE NORMALIZATION
 */
export async function trainModel(
  examples: TrainingExample[],
  eventFilter: string = 'All Events'
): Promise<TrainedModel> {
  console.log(`🎓 Starting model training with ${examples.length} examples...`);
  
  if (examples.length === 0) {
    throw new Error('No training examples provided');
  }
  
  if (examples.length < 50) {
    console.warn(`⚠️  WARNING: Only ${examples.length} examples available.`);
    console.warn(`   This is likely insufficient for reliable ML. Recommend at least 500+ examples.`);
  }
  
  // Split dataset
  const { trainX, trainY, valX, valY } = splitDataset(examples);
  
  // ===== DIAGNOSTIC LOGGING: DATA QUALITY CHECKS =====
  console.log('\n📊 DATA QUALITY DIAGNOSTICS:');
  
  // Check class distribution
  const totalExamples = trainY.length + valY.length;
  const class1Count = [...trainY, ...valY].filter(y => y === 1).length;
  const class0Count = totalExamples - class1Count;
  const classBalance = class1Count / totalExamples;
  
  console.log(`   Class Distribution:`);
  console.log(`     Class 0 (losses): ${class0Count} (${((class0Count/totalExamples)*100).toFixed(1)}%)`);
  console.log(`     Class 1 (wins):   ${class1Count} (${((class1Count/totalExamples)*100).toFixed(1)}%)`);
  console.log(`     Balance ratio: ${classBalance.toFixed(3)}`);
  
  if (class0Count === 0 || class1Count === 0) {
    throw new Error(`❌ FATAL: Dataset has only one class! Class 0: ${class0Count}, Class 1: ${class1Count}. Cannot train model.`);
  }
  
  if (classBalance < 0.3 || classBalance > 0.7) {
    console.warn(`   ⚠️  WARNING: Class imbalance detected (${(classBalance*100).toFixed(1)}% wins). Consider balancing techniques.`);
  }
  
  // Check for NaN/Infinite values in features
  const allFeatures = [...trainX, ...valX];
  let nanCount = 0;
  let infCount = 0;
  
  allFeatures.forEach((features, exampleIdx) => {
    features.forEach((val, featIdx) => {
      if (isNaN(val)) nanCount++;
      if (!isFinite(val)) infCount++;
    });
  });
  
  console.log(`   Feature Quality:`);
  console.log(`     Total feature values: ${allFeatures.length * (allFeatures[0]?.length || 0)}`);
  console.log(`     NaN values: ${nanCount}`);
  console.log(`     Infinite values: ${infCount}`);
  
  if (nanCount > 0 || infCount > 0) {
    throw new Error(`❌ FATAL: Dataset contains ${nanCount} NaN and ${infCount} Infinite values. Fix feature extraction.`);
  }
  
  // Extract feature count from first example (using core features only)
  const featureCount = extractNumericFeatures(examples[0].features).length;
  console.log(`\n   🎯 Using SIMPLIFIED feature set for better generalization:`);
  console.log(`      Total features: ${featureCount} (reduced from 70+ to prevent overfitting)`);
  console.log(`      Core features: ${CORE_FEATURES.join(', ')}`);
  console.log('=' + '='.repeat(60));
  
  // Calculate normalization parameters from training data ONLY (prevent data leakage)
  console.log('\n   📏 Calculating feature normalization parameters...');
  const normalization = calculateNormalization(trainX);
  
  // Apply normalization to all datasets
  console.log('   🔄 Normalizing features...');
  const trainXNorm = normalizeFeatures(trainX, normalization);
  const valXNorm = normalizeFeatures(valX, normalization);
  
  console.log(`   ✅ Normalized ${trainXNorm.length} training + ${valXNorm.length} validation samples`);
  
  // Perform hyperparameter tuning via grid search
  const bestHyperparams = hyperparameterTuning(trainXNorm, trainY, valXNorm, valY);
  
  // Perform k-fold cross-validation for robustness
  if (examples.length >= 50) {
    kFoldCrossValidation(examples, 5, bestHyperparams);
  } else {
    console.log('\n⚠️  Skipping cross-validation due to insufficient data (<50 examples)');
  }
  
  // Train final model on full training set with best hyperparameters
  console.log('\n   🔧 Training final model with best hyperparameters...');
  const model = new LogisticRegression({
    learningRate: bestHyperparams.learningRate,
    numSteps: bestHyperparams.numSteps
  });
  
  // Convert arrays to Matrix objects
  const X = new Matrix(trainXNorm);
  const Y = Matrix.columnVector(trainY);
  
  model.train(X, Y);
  console.log('   ✅ Model training complete');
  
  // Evaluate on validation set (already normalized)
  console.log('   📊 Evaluating model performance...');
  const performance = evaluateModel(model, valXNorm, valY, trainY.length);
  
  console.log(`   ✅ Validation Accuracy: ${(performance.accuracy * 100).toFixed(2)}%`);
  console.log(`   ✅ Brier Score: ${performance.brierScore.toFixed(4)}`);
  console.log(`   ✅ Log Loss: ${performance.logLoss.toFixed(4)}`);
  console.log(`   ✅ ROC-AUC: ${performance.rocAuc.toFixed(4)}`);
  
  // Feature importance analysis (using core features only)
  console.log('\n📊 FEATURE IMPORTANCE ANALYSIS');
  analyzeFeatureImportance(model, CORE_FEATURES);
  
  const trainedAt = new Date().toISOString();
  
  // Save model to cache
  console.log('\n💾 Saving model to cache...');
  const metadata: ModelMetadata = {
    trainedAt,
    datasetSize: examples.length,
    accuracy: performance.accuracy,
    logLoss: performance.logLoss,
    rocAuc: performance.rocAuc,
    brierScore: performance.brierScore,
    eventFilter,
    hyperparameters: {
      learningRate: bestHyperparams.learningRate,
      iterations: bestHyperparams.numSteps
    },
    featureCount,
    crossValidationFolds: examples.length >= 50 ? 5 : 0
  };
  
  try {
    await saveModel(model, normalization, metadata);
  } catch (error) {
    console.error('⚠️  Failed to save model to cache:', error);
  }
  
  return {
    model,
    featureCount,
    normalization,
    trainedAt,
    eventFilter,
    performance
  };
}

/**
 * Evaluate model performance on validation set
 */
function evaluateModel(
  model: LogisticRegression,
  valX: number[][],
  valY: number[],
  trainingSamples: number
): ModelPerformance {
  // Convert validation data to Matrix for prediction
  const valXMatrix = new Matrix(valX);
  
  // Get predictions (probabilities)
  const probabilities = model.predict(valXMatrix);
  
  // Convert to binary predictions (threshold = 0.5)
  const predictions = probabilities.map((p: number) => p >= 0.5 ? 1 : 0);
  
  // Calculate accuracy
  const correct = predictions.filter((pred: number, i: number) => pred === valY[i]).length;
  const accuracy = correct / valY.length;
  
  // Calculate Brier Score (mean squared error of probabilities)
  const brierScore = probabilities.reduce((sum: number, prob: number, i: number) => {
    return sum + Math.pow(prob - valY[i], 2);
  }, 0) / valY.length;
  
  // Calculate Log Loss (binary cross-entropy)
  const epsilon = 1e-15; // Prevent log(0)
  const logLoss = -probabilities.reduce((sum: number, prob: number, i: number) => {
    const p = Math.max(epsilon, Math.min(1 - epsilon, prob));
    const actual = valY[i];
    return sum + (actual * Math.log(p) + (1 - actual) * Math.log(1 - p));
  }, 0) / valY.length;
  
  // Calculate ROC-AUC (simplified approximation)
  const rocAuc = calculateROCAUC(probabilities, valY);
  
  return {
    accuracy,
    brierScore,
    logLoss,
    rocAuc,
    validationSamples: valY.length,
    trainingSamples
  };
}

/**
 * Analyze feature importance based on model weights
 * For logistic regression, larger absolute weights indicate more important features
 * 
 * NOTE: ml-logistic-regression includes bias/intercept as first element in weights array
 */
function analyzeFeatureImportance(model: LogisticRegression, featureNames: string[]): void {
  // Safety check: Ensure model has weights
  if (!model || !model.weights) {
    console.warn('   ⚠️  Model weights not available - skipping feature importance analysis');
    return;
  }

  try {
    // Get model weights (coefficients)
    // IMPORTANT: First element is the intercept/bias term, skip it
    const allWeights = model.weights.to1DArray();
    
    if (!allWeights || allWeights.length === 0) {
      console.warn('   ⚠️  Model weights array is empty - skipping feature importance analysis');
      return;
    }
    
    const weights = allWeights.slice(1); // Skip intercept
    const intercept = allWeights[0];
    
    console.log(`   Intercept (bias): ${intercept.toFixed(4)}`);
    console.log(`   Feature weights: ${weights.length} (should match ${featureNames.length} features)`);
    
    if (weights.length !== featureNames.length) {
      console.warn(`   ⚠️  WARNING: Weight count (${weights.length}) doesn't match feature count (${featureNames.length})`);
      console.warn(`   Feature importance analysis may be misaligned!`);
    }
  
  // Create feature importance scores (absolute value of weights)
  const importance = weights.map((weight: number, i: number) => ({
    feature: featureNames[i] || `feature_${i}`,
    weight,
    absWeight: Math.abs(weight)
  }));
  
  // Sort by absolute weight (descending)
  importance.sort((a, b) => b.absWeight - a.absWeight);
  
  // Display top 10 most important features
  console.log('\n   📈 TOP 10 MOST PREDICTIVE FEATURES:');
  console.log('   ' + '='.repeat(60));
  importance.slice(0, 10).forEach((item, i) => {
    const sign = item.weight > 0 ? '+' : '-';
    const bar = '█'.repeat(Math.floor(item.absWeight * 20));
    console.log(`   ${(i + 1).toString().padStart(2)}. ${item.feature.padEnd(35)} ${sign} ${bar} ${item.absWeight.toFixed(4)}`);
  });
  
    // Show features with near-zero weights (potentially redundant)
    const lowImportance = importance.filter(f => f.absWeight < 0.01);
    if (lowImportance.length > 0) {
      console.log(`\n   ⚠️  ${lowImportance.length} features have very low importance (<0.01) - consider removal:`);
      console.log(`      ${lowImportance.slice(0, 5).map(f => f.feature).join(', ')}${lowImportance.length > 5 ? '...' : ''}`);
    }
  } catch (error) {
    console.warn('   ⚠️  Error analyzing feature importance:', error instanceof Error ? error.message : String(error));
  }
}

/**
 * Calculate ROC-AUC score
 */
function calculateROCAUC(probabilities: number[], labels: number[]): number {
  // Create pairs of (probability, label)
  const pairs = probabilities.map((prob, i) => ({ prob, label: labels[i] }));
  
  // Sort by probability descending
  pairs.sort((a, b) => b.prob - a.prob);
  
  // Count positive and negative samples
  const positives = labels.filter(l => l === 1).length;
  const negatives = labels.length - positives;
  
  if (positives === 0 || negatives === 0) {
    return 0.5; // No discrimination possible
  }
  
  // Calculate AUC using trapezoidal rule
  let truePositives = 0;
  let falsePositives = 0;
  let auc = 0;
  let prevFPR = 0;
  
  for (const pair of pairs) {
    if (pair.label === 1) {
      truePositives++;
    } else {
      falsePositives++;
      const tpr = truePositives / positives;
      const fpr = falsePositives / negatives;
      auc += (fpr - prevFPR) * tpr;
      prevFPR = fpr;
    }
  }
  
  return auc;
}

/**
 * Save trained model to disk WITH normalization parameters
 */
export async function saveModel(trainedModel: TrainedModel): Promise<void> {
  console.log('💾 Saving model to disk...');
  
  // Ensure model directory exists
  await fs.mkdir(MODEL_DIR, { recursive: true });
  
  // Serialize model using built-in toJSON method
  const modelData = trainedModel.model.toJSON();
  
  const serialized = {
    model: modelData,
    featureCount: trainedModel.featureCount,
    normalization: trainedModel.normalization,
    trainedAt: trainedModel.trainedAt,
    eventFilter: trainedModel.eventFilter,
    performance: trainedModel.performance
  };
  
  // Write to file
  await fs.writeFile(MODEL_PATH, JSON.stringify(serialized, null, 2));
  console.log(`   ✅ Model saved to ${MODEL_PATH}`);
  console.log(`   ✅ Normalization params saved (${trainedModel.normalization.featureCount} features)`);
}

/**
 * Load trained model from disk WITH normalization parameters
 */
export async function loadModel(): Promise<TrainedModel | null> {
  try {
    const data = await fs.readFile(MODEL_PATH, 'utf-8');
    const parsed = JSON.parse(data);
    
    // Load model using built-in load method
    const model = LogisticRegression.load(parsed.model);
    
    // Check if normalization params exist (backward compatibility)
    if (!parsed.normalization) {
      console.warn('⚠️ Loaded model without normalization params - predictions may be unstable');
      console.warn('   Please retrain the model to generate normalization parameters');
    }
    
    console.log(`✅ Loaded model trained on ${parsed.trainedAt}`);
    if (parsed.normalization) {
      console.log(`✅ Loaded normalization params (${parsed.normalization.featureCount} features)`);
    }
    
    return {
      model,
      featureCount: parsed.featureCount,
      normalization: parsed.normalization,
      trainedAt: parsed.trainedAt,
      eventFilter: parsed.eventFilter,
      performance: parsed.performance
    };
  } catch (error) {
    console.log('⚠️ No saved model found');
    return null;
  }
}

/**
 * Predict match outcome using trained model
 * CRITICAL: Applies normalization using saved parameters before prediction
 */
export function predictMatch(
  model: LogisticRegression,
  features: Record<string, any>,
  normalization?: NormalizationParams
): { probability: number; confidence: number; warning?: string } {
  // CRITICAL: Extract numeric features only (excluding metadata)
  // This MUST match the feature shape used during training
  let featureArray = extractNumericFeatures(features);
  
  // Log feature statistics BEFORE normalization
  console.log('\n🔍 PREDICTION FEATURE DIAGNOSTICS (Raw):');
  console.log(`   Total features: ${featureArray.length}`);
  console.log(`   Min value: ${Math.min(...featureArray).toFixed(4)}`);
  console.log(`   Max value: ${Math.max(...featureArray).toFixed(4)}`);
  console.log(`   Avg value: ${(featureArray.reduce((sum, v) => sum + v, 0) / featureArray.length).toFixed(4)}`);
  console.log(`   Zero features: ${featureArray.filter(v => v === 0).length}`);
  
  // Log sample feature values for key metrics
  console.log('\n📊 Sample Feature Values (Raw):');
  console.log(`   team1_tir: ${features.team1_tir?.toFixed(2)}`);
  console.log(`   team2_tir: ${features.team2_tir?.toFixed(2)}`);
  console.log(`   team1_avg_piv: ${features.team1_avg_piv?.toFixed(2)}`);
  console.log(`   team2_avg_piv: ${features.team2_avg_piv?.toFixed(2)}`);
  console.log(`   delta_tir: ${features.delta_tir?.toFixed(2)}`);
  console.log(`   delta_avg_piv: ${features.delta_avg_piv?.toFixed(2)}`);
  
  // Apply normalization if parameters are provided
  if (normalization) {
    console.log('\n📏 Applying feature normalization...');
    featureArray = normalizeSingleFeature(featureArray, normalization);
    
    console.log('📊 Sample Feature Values (Normalized):');
    console.log(`   Min (normalized): ${Math.min(...featureArray).toFixed(4)}`);
    console.log(`   Max (normalized): ${Math.max(...featureArray).toFixed(4)}`);
    console.log(`   Avg (normalized): ${(featureArray.reduce((sum, v) => sum + v, 0) / featureArray.length).toFixed(4)}`);
  } else {
    console.warn('\n⚠️  No normalization parameters provided - predictions may be unstable');
    console.warn('   Model was likely trained without normalization');
  }
  
  // Convert to Matrix for prediction
  const featureMatrix = new Matrix([featureArray]);
  const probabilities = model.predict(featureMatrix);
  let probability = probabilities[0];
  
  // VALIDATION: Clamp extreme predictions to reasonable range
  // With normalization, extreme predictions should be rare, so we use tighter bounds (98%/2%)
  const originalProbability = probability;
  let warning: string | undefined;
  const clampThreshold = normalization ? 0.98 : 0.95; // Tighter bounds with normalization
  const clampFloor = normalization ? 0.02 : 0.05;
  
  if (probability > clampThreshold) {
    console.warn(`⚠️  EXTREME PREDICTION DETECTED: ${(probability * 100).toFixed(1)}% - clamping to ${(clampThreshold * 100).toFixed(0)}%`);
    probability = clampThreshold;
    warning = normalization 
      ? `Prediction was extremely confident (${(originalProbability * 100).toFixed(1)}%). Even with normalization, this suggests strong team disparity or limited data.`
      : `Prediction was extremely confident (${(originalProbability * 100).toFixed(1)}%). Model needs retraining with feature normalization.`;
  } else if (probability < clampFloor) {
    console.warn(`⚠️  EXTREME PREDICTION DETECTED: ${(probability * 100).toFixed(1)}% - clamping to ${(clampFloor * 100).toFixed(0)}%`);
    probability = clampFloor;
    warning = normalization
      ? `Prediction was extremely confident (${((1 - originalProbability) * 100).toFixed(1)}% for opposing team). Even with normalization, this suggests strong team disparity or limited data.`
      : `Prediction was extremely confident (${((1 - originalProbability) * 100).toFixed(1)}% for opposing team). Model needs retraining with feature normalization.`;
  }
  
  // Calculate confidence (distance from 0.5)
  const confidence = Math.abs(probability - 0.5) * 2;
  
  console.log(`\n🎯 Final Prediction: ${(probability * 100).toFixed(1)}% win probability (confidence: ${(confidence * 100).toFixed(1)}%)`);
  
  return { probability, confidence, warning };
}
