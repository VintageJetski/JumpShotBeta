import { TeamWithTIR, PlayerWithPIV } from '@shared/schema';
import { Request, Response } from 'express';
import { HeadToHeadAnalysis } from './headToHeadAnalyzer';

interface PredictionFactors {
  basePrediction: {
    weight: number;
    team1Score: number;
    team2Score: number;
    breakdown: {
      tirComparison: number;
      avgPIVComparison: number;
    };
  };
  mapSpecific: {
    weight: number;
    team1Score: number;
    team2Score: number;
    breakdown: {
      mapWinRate: number;
      sideAdvantages: number;
      pickPreference: number;
    };
  };
  economic: {
    weight: number;
    team1Score: number;
    team2Score: number;
    breakdown: {
      econEfficiency: number;
      forceBuySuccess: number;
      fullBuyWinRate: number;
    };
  };
  momentum: {
    weight: number;
    team1Score: number;
    team2Score: number;
    breakdown: {
      pistolRoundWR: number;
      comebackFactor: number;
      closingFactor: number;
    };
  };
  headToHead: {
    weight: number;
    team1Score: number;
    team2Score: number;
    breakdown: {
      previousMatchups: number;
      mapSpecificH2H: number;
    };
    data?: HeadToHeadAnalysis;
  };
  deficiency: {
    weight: number;
    team1Score: number;
    team2Score: number;
    breakdown: {
      criticalDeficiencies: number;
      exploitableWeaknesses: number;
    };
  };
}

interface TeamDeficiencySummary {
  topDeficiencies: Array<{
    name: string;
    currentValue: number;
    benchmark: number;
    deficit: number;
    severity: string;
    flag: string;
  }>;
  strengths: Array<{
    name: string;
    currentValue: number;
    flag: string;
  }>;
}

interface MapPerformance {
  strongest: Array<{ mapName: string; winRate: number; gamesPlayed: number; }>;
  weakest: Array<{ mapName: string; winRate: number; gamesPlayed: number; }>;
}

interface MatchHistoryItem {
  file_id: string;
  match_name: string;
  map_name: string;
  match_date: string;
  winner_team_id: number;
  defeated_team_id: number;
  winner_score: number;
  defeated_score: number;
  game_number: string;
  event_id: string | number;
}

interface PredictionResponse {
  team1Name: string;
  team2Name: string;
  team1WinProbability: number;
  team2WinProbability: number;
  confidence: 'low' | 'medium' | 'high';
  factors: PredictionFactors;
  insights: string[];
  mapName?: string;
  team1Deficiencies?: TeamDeficiencySummary;
  team2Deficiencies?: TeamDeficiencySummary;
  team1MapPerformance?: MapPerformance;
  team2MapPerformance?: MapPerformance;
  team1MatchHistory?: MatchHistoryItem[];
  team2MatchHistory?: MatchHistoryItem[];
}

/**
 * Calculate base prediction: TIR (20%) + Average PIV (15%)
 * WARNING: Returns 0 when teams are equal - this is correct, not a bug
 */
function calculateBasePrediction(
  team1: TeamWithTIR,
  team2: TeamWithTIR,
  team1Players: PlayerWithPIV[],
  team2Players: PlayerWithPIV[]
): { team1Score: number; team2Score: number; breakdown: any } {
  // TIR comparison (20% of total, so 0.20 / 0.35 = 0.571 of base)
  const team1TIR = team1.tir || 0;
  const team2TIR = team2.tir || 0;
  
  // Log fallback usage for data validation
  if (team1TIR === 0 || team2TIR === 0) {
    console.warn(`⚠️  BasePrediction: Missing TIR data - Team1: ${team1TIR || 'missing'}, Team2: ${team2TIR || 'missing'}`);
  }
  
  const tirRatio = (team1TIR + team2TIR) > 0 ? team1TIR / (team1TIR + team2TIR) : 0.5;
  const tirScore = (tirRatio - 0.5) * 2; // Convert to -1 to 1 scale
  
  // Average PIV comparison (15% of total, so 0.15 / 0.35 = 0.429 of base)
  const team1AvgPIV = team1Players.length > 0 
    ? team1Players.reduce((sum, p) => sum + (p.piv || 0), 0) / team1Players.length
    : 0;
  const team2AvgPIV = team2Players.length > 0
    ? team2Players.reduce((sum, p) => sum + (p.piv || 0), 0) / team2Players.length
    : 0;
  
  // Log fallback usage for data validation
  if (team1AvgPIV === 0 || team2AvgPIV === 0) {
    console.warn(`⚠️  BasePrediction: Missing PIV data - Team1 Avg: ${team1AvgPIV.toFixed(2)}, Team2 Avg: ${team2AvgPIV.toFixed(2)}`);
  }
  
  const pivRatio = (team1AvgPIV + team2AvgPIV) > 0 ? team1AvgPIV / (team1AvgPIV + team2AvgPIV) : 0.5;
  const pivScore = (pivRatio - 0.5) * 2;
  
  // Weighted combination
  const team1Score = tirScore * 0.571 + pivScore * 0.429;
  
  console.log(`📊 BasePrediction: TIR(${team1TIR.toFixed(2)} vs ${team2TIR.toFixed(2)})=${tirScore.toFixed(3)}, PIV(${team1AvgPIV.toFixed(2)} vs ${team2AvgPIV.toFixed(2)})=${pivScore.toFixed(3)}, Final=${team1Score.toFixed(3)}`);
  
  return {
    team1Score,
    team2Score: -team1Score,
    breakdown: {
      tirComparison: tirScore,
      avgPIVComparison: pivScore
    }
  };
}

/**
 * Normalize map name: remove "de_" prefix and convert to lowercase
 */
function normalizeMapName(mapName: string): string {
  return mapName.toLowerCase().replace(/^de_/, '');
}

/**
 * Calculate map-specific prediction: Map win rate (10%) + Side advantages (7%) + Pick preference (3%)
 */
async function calculateMapSpecific(
  team1Name: string,
  team2Name: string,
  mapName?: string
): Promise<{ team1Score: number; team2Score: number; breakdown: any }> {
  try {
    // If no map specified, return neutral
    if (!mapName) {
      return {
        team1Score: 0,
        team2Score: 0,
        breakdown: { mapWinRate: 0, sideAdvantages: 0, pickPreference: 0 }
      };
    }
    
    const normalizedMap = normalizeMapName(mapName);
    
    const { analyzeMapPool } = await import('./mapPoolAnalyzer');
    const [team1MapData, team2MapData] = await Promise.all([
      analyzeMapPool(team1Name),
      analyzeMapPool(team2Name)
    ]);
    
    const map1 = team1MapData.mapPool[normalizedMap];
    const map2 = team2MapData.mapPool[normalizedMap];
    
    // Map win rate comparison (50% of map-specific, 10% total)
    const winRate1 = map1?.winRate || 0.5;
    const winRate2 = map2?.winRate || 0.5;
    const winRateScore = (winRate1 - winRate2);
    
    // Side advantages (35% of map-specific, 7% total)
    const ctAdvantage1 = (map1?.ctWinRate || 0.5) - 0.5;
    const ctAdvantage2 = (map2?.ctWinRate || 0.5) - 0.5;
    const sideScore = (ctAdvantage1 - ctAdvantage2);
    
    // Pick preference (15% of map-specific, 3% total)
    const pickRate1 = map1?.pickRate || 0;
    const pickRate2 = map2?.pickRate || 0;
    const pickScore = (pickRate1 - pickRate2);
    
    const team1Score = winRateScore * 0.5 + sideScore * 0.35 + pickScore * 0.15;
    
    return {
      team1Score,
      team2Score: -team1Score,
      breakdown: {
        mapWinRate: winRateScore,
        sideAdvantages: sideScore,
        pickPreference: pickScore
      }
    };
  } catch (error) {
    console.error('Error calculating map-specific factors:', error);
    return {
      team1Score: 0,
      team2Score: 0,
      breakdown: { mapWinRate: 0, sideAdvantages: 0, pickPreference: 0 }
    };
  }
}

/**
 * Fetch round metrics for economic/momentum analysis
 */
async function getRoundMetrics(teamName: string): Promise<any> {
  try {
    const { calculateTeamRoundMetrics } = await import('./roundAnalytics');
    const { loadRoundData } = await import('./roundAnalytics');
    
    const rounds = await loadRoundData();
    const metrics = calculateTeamRoundMetrics(rounds, teamName);
    return metrics;
  } catch (error) {
    console.error(`Error fetching round metrics for ${teamName}:`, error);
    return null;
  }
}

/**
 * Calculate economic prediction: Econ efficiency (8%) + Force buy (4%) + Full buy (3%)
 */
async function calculateEconomic(
  team1Name: string,
  team2Name: string
): Promise<{ team1Score: number; team2Score: number; breakdown: any }> {
  const [metrics1, metrics2] = await Promise.all([
    getRoundMetrics(team1Name),
    getRoundMetrics(team2Name)
  ]);
  
  if (!metrics1 || !metrics2) {
    return {
      team1Score: 0,
      team2Score: 0,
      breakdown: { econEfficiency: 0, forceBuySuccess: 0, fullBuyWinRate: 0 }
    };
  }
  
  // Econ efficiency ratio (53% of economic, 8% total)
  const econDiff = (metrics1.econEfficiencyRatio - metrics2.econEfficiencyRatio) / 10;
  const econScore = Math.max(-1, Math.min(1, econDiff));
  
  // Force buy success (27% of economic, 4% total)
  const forceDiff = metrics1.forceRoundWinRate - metrics2.forceRoundWinRate;
  const forceScore = forceDiff;
  
  // Full buy win rate (20% of economic, 3% total)
  const fullBuyDiff = metrics1.fullBuyWinRate - metrics2.fullBuyWinRate;
  const fullBuyScore = fullBuyDiff;
  
  const team1Score = econScore * 0.53 + forceScore * 0.27 + fullBuyScore * 0.20;
  
  return {
    team1Score,
    team2Score: -team1Score,
    breakdown: {
      econEfficiency: econScore,
      forceBuySuccess: forceScore,
      fullBuyWinRate: fullBuyScore
    }
  };
}

/**
 * Normalize team name for fuzzy matching (matches common aliases)
 */
function normalizeTeamName(teamName: string): string {
  const normalized = teamName.toLowerCase().trim();
  
  const aliases: Record<string, string> = {
    'navi': 'natus vincere',
    'natus vincere': 'natus vincere',
    "na'vi": 'natus vincere',
    'vp': 'virtus.pro',
    'virtus pro': 'virtus.pro',
    'faze': 'faze',
    'faze clan': 'faze',
    'g2': 'g2',
    'g2 esports': 'g2',
    'mouz': 'mouz',
    'mousesports': 'mouz',
    'spirit': 'spirit',
    'team spirit': 'spirit',
    'liquid': 'liquid',
    'team liquid': 'liquid',
    'vitality': 'vitality',
    'team vitality': 'vitality',
    'heroic': 'heroic',
    'astralis': 'astralis',
    'fnatic': 'fnatic',
    'big': 'big',
    'ence': 'ence',
    'eternal fire': 'eternal fire',
    'falcons': 'falcons',
    '3dmax': '3dmax',
    'complexity': 'complexity',
    'col': 'complexity',
    'the mongolz': 'the mongolz',
    'mongolz': 'the mongolz',
    'gamerlegion': 'gamerlegion',
    'apeks': 'apeks',
    'aurora': 'aurora',
    'furia': 'furia',
    'natus-vincere': 'natus vincere'
  };
  
  return aliases[normalized] || normalized;
}

/**
 * Check if team names match using fuzzy comparison
 */
function teamMatchesWinner(teamName: string, winnerName: string): boolean {
  if (!winnerName) return false;
  
  const normalizedTeam = normalizeTeamName(teamName);
  const normalizedWinner = normalizeTeamName(winnerName);
  
  // Exact match
  if (normalizedWinner === normalizedTeam) return true;
  
  // Partial match (either contains the other)
  if (normalizedWinner.includes(normalizedTeam) || normalizedTeam.includes(normalizedWinner)) {
    return true;
  }
  
  return false;
}

/**
 * Calculate recent form from match history
 */
async function calculateRecentForm(
  team1Name: string,
  team2Name: string,
  mapName?: string
): Promise<{ team1Form: number; team2Form: number }> {
  try {
    const { supabaseDataLoader } = await import('./supabaseDataLoader');
    
    // Load last 10 matches for both teams
    const [team1History, team2History] = await Promise.all([
      supabaseDataLoader.loadMatchHistory(team1Name, 10),
      supabaseDataLoader.loadMatchHistory(team2Name, 10)
    ]);
    
    // Calculate overall recent form (last 10 matches)
    const calculateFormScore = (history: any[], teamName: string) => {
      if (!history || history.length === 0) return 0.5;
      
      // Filter by map if specified
      const relevantMatches = mapName
        ? history.filter(m => normalizeMapName(m.map_name) === normalizeMapName(mapName))
        : history;
      
      if (relevantMatches.length === 0) return 0.5;
      
      // Calculate win rate using normalized team matching with winner_team_name
      const wins = relevantMatches.filter(m => m.winner_team_name && teamMatchesWinner(teamName, m.winner_team_name)).length;
      
      return wins / relevantMatches.length;
    };
    
    const team1FormScore = calculateFormScore(team1History, team1Name);
    const team2FormScore = calculateFormScore(team2History, team2Name);
    
    return { team1Form: team1FormScore, team2Form: team2FormScore };
  } catch (error) {
    console.error('Error calculating recent form:', error);
    return { team1Form: 0.5, team2Form: 0.5 };
  }
}

/**
 * Calculate momentum prediction: Pistol WR (3%) + Comeback (2.5%) + Closing (2.5%) + Recent Form (2%)
 */
async function calculateMomentum(
  team1Name: string,
  team2Name: string,
  mapName?: string
): Promise<{ team1Score: number; team2Score: number; breakdown: any }> {
  const [metrics1, metrics2, recentForm] = await Promise.all([
    getRoundMetrics(team1Name),
    getRoundMetrics(team2Name),
    calculateRecentForm(team1Name, team2Name, mapName)
  ]);
  
  if (!metrics1 || !metrics2) {
    return {
      team1Score: 0,
      team2Score: 0,
      breakdown: { pistolRoundWR: 0, comebackFactor: 0, closingFactor: 0, recentForm: 0 }
    };
  }
  
  // Pistol round WR (30% of momentum, 3% total)
  const pistolDiff = metrics1.pistolRoundWinRate - metrics2.pistolRoundWinRate;
  
  // Comeback factor (25% of momentum, 2.5% total)
  const comebackDiff = metrics1.comebackFactor - metrics2.comebackFactor;
  
  // Closing factor (25% of momentum, 2.5% total)
  const closingDiff = metrics1.closingFactor - metrics2.closingFactor;
  
  // Recent form (20% of momentum, 2% total)
  const formDiff = (recentForm.team1Form - recentForm.team2Form) * 2; // Scale to -1 to 1
  
  const team1Score = pistolDiff * 0.3 + comebackDiff * 0.25 + closingDiff * 0.25 + formDiff * 0.2;
  
  return {
    team1Score,
    team2Score: -team1Score,
    breakdown: {
      pistolRoundWR: pistolDiff,
      comebackFactor: comebackDiff,
      closingFactor: closingDiff,
      recentForm: formDiff
    }
  };
}

/**
 * Calculate H2H prediction: Previous matchups (6%) + Map-specific H2H (4%)
 */
async function calculateHeadToHead(
  team1Name: string,
  team2Name: string,
  mapName?: string
): Promise<{ team1Score: number; team2Score: number; breakdown: any; data?: HeadToHeadAnalysis }> {
  try {
    const { analyzeHeadToHead } = await import('./headToHeadAnalyzer');
    const h2hData = await analyzeHeadToHead(team1Name, team2Name);
    
    // If no H2H data, return neutral
    if (h2hData.totalMatches === 0) {
      return {
        team1Score: 0,
        team2Score: 0,
        breakdown: { previousMatchups: 0, mapSpecificH2H: 0 },
        data: h2hData
      };
    }
    
    // Previous matchups (60% of H2H, 6% total)
    const winRateDiff = h2hData.team1WinRate - 0.5; // Center around 0.5
    const matchupScore = winRateDiff * 2; // Scale to -1 to 1
    
    // Map-specific H2H (40% of H2H, 4% total)
    let mapH2HScore = 0;
    if (mapName) {
      const normalizedMap = normalizeMapName(mapName);
      const mapData = h2hData.mapBreakdown.find(m => 
        normalizeMapName(m.mapName) === normalizedMap
      );
      if (mapData) {
        const mapWinRateDiff = mapData.team1WinRate - 0.5;
        mapH2HScore = mapWinRateDiff * 2;
      }
    }
    
    const team1Score = matchupScore * 0.6 + mapH2HScore * 0.4;
    
    return {
      team1Score,
      team2Score: -team1Score,
      breakdown: {
        previousMatchups: matchupScore,
        mapSpecificH2H: mapH2HScore
      },
      data: h2hData
    };
  } catch (error) {
    console.error('Error calculating H2H factors:', error);
    return {
      team1Score: 0,
      team2Score: 0,
      breakdown: { previousMatchups: 0, mapSpecificH2H: 0 }
    };
  }
}

/**
 * Calculate deficiency prediction: Critical count (6%) + Exploitable (4%)
 */
async function calculateDeficiency(
  team1Players: PlayerWithPIV[],
  team2Players: PlayerWithPIV[]
): Promise<{ 
  team1Score: number; 
  team2Score: number; 
  breakdown: any;
  team1Analysis?: TeamDeficiencySummary;
  team2Analysis?: TeamDeficiencySummary;
}> {
  try {
    const { analyzeTeamDeficiencies } = await import('./deficiencyAnalyzer');
    
    const [analysis1, analysis2] = await Promise.all([
      analyzeTeamDeficiencies(team1Players),
      analyzeTeamDeficiencies(team2Players)
    ]);
    
    // Count critical deficiencies (60% of deficiency, 6% total)
    const critical1 = analysis1.deficiencies.filter(d => d.severity === 'critical').length;
    const critical2 = analysis2.deficiencies.filter(d => d.severity === 'critical').length;
    const criticalDiff = critical2 - critical1; // Reverse: more deficiencies = worse
    const criticalScore = Math.max(-1, Math.min(1, criticalDiff / 3));
    
    // Exploitable weaknesses (40% of deficiency, 4% total)
    const severe1 = analysis1.deficiencies.filter(d => d.severity === 'high').length;
    const severe2 = analysis2.deficiencies.filter(d => d.severity === 'high').length;
    const severeDiff = severe2 - severe1;
    const severeScore = Math.max(-1, Math.min(1, severeDiff / 5));
    
    const team1Score = criticalScore * 0.6 + severeScore * 0.4;
    
    // Format deficiency summaries for frontend
    const team1Analysis: TeamDeficiencySummary = {
      topDeficiencies: analysis1.topThreeDeficiencies.map(d => ({
        name: d.name,
        currentValue: d.currentValue,
        benchmark: d.benchmark,
        deficit: d.deficit,
        severity: d.severity,
        flag: d.flag
      })),
      strengths: analysis1.strengths.map(s => ({
        name: s.name,
        currentValue: s.currentValue,
        flag: s.flag
      }))
    };
    
    const team2Analysis: TeamDeficiencySummary = {
      topDeficiencies: analysis2.topThreeDeficiencies.map(d => ({
        name: d.name,
        currentValue: d.currentValue,
        benchmark: d.benchmark,
        deficit: d.deficit,
        severity: d.severity,
        flag: d.flag
      })),
      strengths: analysis2.strengths.map(s => ({
        name: s.name,
        currentValue: s.currentValue,
        flag: s.flag
      }))
    };
    
    return {
      team1Score,
      team2Score: -team1Score,
      breakdown: {
        criticalDeficiencies: criticalScore,
        exploitableWeaknesses: severeScore
      },
      team1Analysis,
      team2Analysis
    };
  } catch (error) {
    console.error('Error calculating deficiency factors:', error);
    return {
      team1Score: 0,
      team2Score: 0,
      breakdown: { criticalDeficiencies: 0, exploitableWeaknesses: 0 }
    };
  }
}

/**
 * Generate insights based on prediction factors
 */
function generateInsights(factors: PredictionFactors, team1Name: string, team2Name: string): string[] {
  const insights: string[] = [];
  
  // Base prediction insights
  if (Math.abs(factors.basePrediction.team1Score) > 0.3) {
    const leader = factors.basePrediction.team1Score > 0 ? team1Name : team2Name;
    insights.push(`${leader} has superior base metrics (TIR + PIV)`);
  }
  
  // Map-specific insights
  if (Math.abs(factors.mapSpecific.team1Score) > 0.2) {
    const leader = factors.mapSpecific.team1Score > 0 ? team1Name : team2Name;
    insights.push(`${leader} shows stronger map-specific performance`);
  }
  
  // Economic insights
  if (Math.abs(factors.economic.team1Score) > 0.2) {
    const leader = factors.economic.team1Score > 0 ? team1Name : team2Name;
    insights.push(`${leader} demonstrates better economic management`);
  }
  
  // Momentum insights
  if (Math.abs(factors.momentum.team1Score) > 0.15) {
    const leader = factors.momentum.team1Score > 0 ? team1Name : team2Name;
    insights.push(`${leader} has momentum advantage (pistol rounds, comebacks)`);
  }
  
  // H2H insights
  if (Math.abs(factors.headToHead.team1Score) > 0.2) {
    const leader = factors.headToHead.team1Score > 0 ? team1Name : team2Name;
    insights.push(`${leader} dominates the head-to-head matchup history`);
  }
  
  // Deficiency insights
  if (Math.abs(factors.deficiency.team1Score) > 0.2) {
    const leader = factors.deficiency.team1Score > 0 ? team1Name : team2Name;
    const weaker = factors.deficiency.team1Score > 0 ? team2Name : team1Name;
    insights.push(`${weaker} has exploitable deficiencies that ${leader} can target`);
  }
  
  return insights;
}

/**
 * Main prediction function combining all factors
 */
export async function predictMatch(
  team1: TeamWithTIR,
  team2: TeamWithTIR,
  team1Players: PlayerWithPIV[],
  team2Players: PlayerWithPIV[],
  mapName?: string
): Promise<PredictionResponse> {
  console.log(`🎯 Predicting match: ${team1.name} vs ${team2.name}${mapName ? ` on ${mapName}` : ''}`);
  
  // Calculate all factors in parallel including map pool data and match history
  const { analyzeMapPool } = await import('./mapPoolAnalyzer');
  const { supabaseDataLoader } = await import('./supabaseDataLoader');
  
  const [base, mapSpecific, economic, momentum, h2h, deficiency, team1MapPool, team2MapPool, team1History, team2History] = await Promise.all([
    Promise.resolve(calculateBasePrediction(team1, team2, team1Players, team2Players)),
    calculateMapSpecific(team1.name, team2.name, mapName),
    calculateEconomic(team1.name, team2.name),
    calculateMomentum(team1.name, team2.name, mapName),
    calculateHeadToHead(team1.name, team2.name, mapName),
    calculateDeficiency(team1Players, team2Players),
    analyzeMapPool(team1.name),
    analyzeMapPool(team2.name),
    supabaseDataLoader.loadMatchHistory(team1.name, 50),
    supabaseDataLoader.loadMatchHistory(team2.name, 50)
  ]);
  
  // Dynamic weight distribution: when no map selected, redistribute 20% map weight proportionally
  // Map-specific mode: Base 35%, Map 20%, Econ 15%, Momentum 10%, H2H 10%, Deficiency 10%
  // All Maps mode: Base 43.75%, Map 0%, Econ 18.75%, Momentum 12.5%, H2H 12.5%, Deficiency 12.5%
  const hasMapSelected = !!mapName;
  const weights = hasMapSelected 
    ? { base: 0.35, map: 0.20, econ: 0.15, momentum: 0.10, h2h: 0.10, deficiency: 0.10 }
    : { base: 0.4375, map: 0.00, econ: 0.1875, momentum: 0.125, h2h: 0.125, deficiency: 0.125 };
  
  const factors: PredictionFactors = {
    basePrediction: { ...base, weight: weights.base },
    mapSpecific: { ...mapSpecific, weight: weights.map },
    economic: { ...economic, weight: weights.econ },
    momentum: { ...momentum, weight: weights.momentum },
    headToHead: { ...h2h, weight: weights.h2h },
    deficiency: { ...deficiency, weight: weights.deficiency }
  };
  
  // Calculate weighted final score with NaN detection
  const baseContribution = base.team1Score * weights.base;
  const mapContribution = mapSpecific.team1Score * weights.map;
  const econContribution = economic.team1Score * weights.econ;
  const momentumContribution = momentum.team1Score * weights.momentum;
  const h2hContribution = h2h.team1Score * weights.h2h;
  const deficiencyContribution = deficiency.team1Score * weights.deficiency;
  
  // Check for NaN in any component
  let team1FinalScore: number;
  
  if (isNaN(baseContribution) || isNaN(mapContribution) || isNaN(econContribution) || 
      isNaN(momentumContribution) || isNaN(h2hContribution) || isNaN(deficiencyContribution)) {
    console.error('❌ NaN DETECTED IN PREDICTION COMPONENTS:');
    console.error(`   Base: ${base.team1Score} × ${weights.base} = ${baseContribution} ${isNaN(baseContribution) ? '⚠️ NaN' : ''}`);
    console.error(`   Map: ${mapSpecific.team1Score} × ${weights.map} = ${mapContribution} ${isNaN(mapContribution) ? '⚠️ NaN' : ''}`);
    console.error(`   Econ: ${economic.team1Score} × ${weights.econ} = ${econContribution} ${isNaN(econContribution) ? '⚠️ NaN' : ''}`);
    console.error(`   Momentum: ${momentum.team1Score} × ${weights.momentum} = ${momentumContribution} ${isNaN(momentumContribution) ? '⚠️ NaN' : ''}`);
    console.error(`   H2H: ${h2h.team1Score} × ${weights.h2h} = ${h2hContribution} ${isNaN(h2hContribution) ? '⚠️ NaN' : ''}`);
    console.error(`   Deficiency: ${deficiency.team1Score} × ${weights.deficiency} = ${deficiencyContribution} ${isNaN(deficiencyContribution) ? '⚠️ NaN' : ''}`);
    
    // Replace NaN values with 0 to prevent total failure
    const safeBase = isNaN(baseContribution) ? 0 : baseContribution;
    const safeMap = isNaN(mapContribution) ? 0 : mapContribution;
    const safeEcon = isNaN(econContribution) ? 0 : econContribution;
    const safeMomentum = isNaN(momentumContribution) ? 0 : momentumContribution;
    const safeH2H = isNaN(h2hContribution) ? 0 : h2hContribution;
    const safeDeficiency = isNaN(deficiencyContribution) ? 0 : deficiencyContribution;
    
    team1FinalScore = safeBase + safeMap + safeEcon + safeMomentum + safeH2H + safeDeficiency;
    console.warn(`⚠️  Using safe fallback score: ${team1FinalScore.toFixed(3)} (NaN components replaced with 0)`);
  } else {
    team1FinalScore = baseContribution + mapContribution + econContribution + momentumContribution + h2hContribution + deficiencyContribution;
  }
  
  console.log(`🎯 Final Weighted Score: ${team1FinalScore.toFixed(3)} (Base=${baseContribution.toFixed(3)}, Map=${mapContribution.toFixed(3)}, Econ=${econContribution.toFixed(3)}, Mom=${momentumContribution.toFixed(3)}, H2H=${h2hContribution.toFixed(3)}, Def=${deficiencyContribution.toFixed(3)})`);
  
  // Convert to probability (0-1 scale)
  // Score ranges from -1 to 1, use sigmoid-like transformation for more decisive predictions
  // Increased from 0.4 to 0.48 for wider spread on obvious mismatches
  const team1Probability = 0.5 + (team1FinalScore * 0.48);
  const team1WinProbability = Math.max(0.05, Math.min(0.95, team1Probability)); // Clamp 5-95%
  const team2WinProbability = 1 - team1WinProbability;
  
  // Determine confidence level - adjusted thresholds for new probability range
  const spread = Math.abs(team1WinProbability - 0.5);
  const confidence: 'low' | 'medium' | 'high' = 
    spread > 0.20 ? 'high' :    // 70%+ or 30%- now qualifies as high
    spread > 0.10 ? 'medium' :  // 60-70% or 30-40% is medium
    'low';                       // 40-60% is low
  
  const insights = generateInsights(factors, team1.name, team2.name);
  
  // Extract top 3 strongest and weakest maps for each team
  // Note: mapPool contains lowercase map names (e.g., "ancient", "nuke") from analyzeMapPool
  const getTopMaps = (mapPool: any) => {
    if (!mapPool || !mapPool.mapPool) {
      console.warn('⚠️ No map pool data available');
      return { strongest: [], weakest: [] };
    }
    
    const maps = Object.entries(mapPool.mapPool as Record<string, any>)
      .filter(([_, stats]: [string, any]) => stats && stats.gamesPlayed >= 3) // Min 3 games for reliability
      .map(([mapName, stats]: [string, any]) => ({
        mapName,
        winRate: stats.winRate * 100, // Convert to percentage
        gamesPlayed: stats.gamesPlayed
      }))
      .sort((a, b) => b.winRate - a.winRate);
    
    console.log(`📊 Processed ${maps.length} maps with ≥3 games`);
    
    return {
      strongest: maps.slice(0, 3),
      weakest: maps.slice(-3).reverse()
    };
  };
  
  const team1Maps = getTopMaps(team1MapPool);
  const team2Maps = getTopMaps(team2MapPool);
  
  return {
    team1Name: team1.name,
    team2Name: team2.name,
    team1WinProbability: team1WinProbability * 100,
    team2WinProbability: team2WinProbability * 100,
    confidence,
    factors,
    insights,
    mapName,
    team1Deficiencies: deficiency.team1Analysis,
    team2Deficiencies: deficiency.team2Analysis,
    team1MapPerformance: team1Maps,
    team2MapPerformance: team2Maps,
    team1MatchHistory: team1History,
    team2MatchHistory: team2History
  };
}
