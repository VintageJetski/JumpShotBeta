import { TeamWithTIR, PlayerWithPIV } from '@shared/schema';
import { predictMatch } from './matchPredictor';
import { HeadToHeadAnalysis } from './headToHeadAnalyzer';

export interface SeriesScenario {
  outcome: string; // e.g., "2-0", "2-1", "3-0", etc.
  probability: number; // 0-100
  teamName: string;
}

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

export interface SeriesPredictionResponse {
  team1Name: string;
  team2Name: string;
  seriesFormat: 'BO1' | 'BO3' | 'BO5';
  maps: string[];
  scenarios: SeriesScenario[];
  mostLikelyOutcome: SeriesScenario;
  mapPredictions: Array<{
    mapName: string;
    team1Probability: number;
    team2Probability: number;
    confidence: 'low' | 'medium' | 'high';
    insights: string[];
    factors: PredictionFactors;
  }>;
  confidence: 'low' | 'medium' | 'high';
  insights: string[];
  team1Deficiencies?: TeamDeficiencySummary;
  team2Deficiencies?: TeamDeficiencySummary;
  team1MapPerformance?: MapPerformance;
  team2MapPerformance?: MapPerformance;
  team1MatchHistory?: MatchHistoryItem[];
  team2MatchHistory?: MatchHistoryItem[];
}

/**
 * Calculate BO3 series scenarios
 * 
 * Scenarios:
 * - Team A 2-0: P(Map1_A) × P(Map2_A)
 * - Team A 2-1: [P(Map1_A) × P(Map2_B) × P(Map3_A)] + [P(Map1_B) × P(Map2_A) × P(Map3_A)]
 * - Team B 2-1: [P(Map1_A) × P(Map2_B) × P(Map3_B)] + [P(Map1_B) × P(Map2_A) × P(Map3_B)]
 * - Team B 2-0: P(Map1_B) × P(Map2_B)
 */
function calculateBO3Scenarios(
  team1Name: string,
  team2Name: string,
  mapProbs: Array<{ team1: number; team2: number }>
): SeriesScenario[] {
  // Convert percentages to decimals (0-1)
  const p1 = [
    mapProbs[0].team1 / 100,
    mapProbs[1].team1 / 100,
    mapProbs[2].team1 / 100
  ];
  const p2 = [
    mapProbs[0].team2 / 100,
    mapProbs[1].team2 / 100,
    mapProbs[2].team2 / 100
  ];

  // Calculate scenarios
  const team1_2_0 = p1[0] * p1[1];
  const team1_2_1 = (p1[0] * p2[1] * p1[2]) + (p2[0] * p1[1] * p1[2]);
  const team2_2_1 = (p1[0] * p2[1] * p2[2]) + (p2[0] * p1[1] * p2[2]);
  const team2_2_0 = p2[0] * p2[1];

  // Convert back to percentages (outcome shows score from team1 perspective)
  return [
    { outcome: '2-0', probability: team1_2_0 * 100, teamName: team1Name },
    { outcome: '2-1', probability: team1_2_1 * 100, teamName: team1Name },
    { outcome: '1-2', probability: team2_2_1 * 100, teamName: team2Name },
    { outcome: '0-2', probability: team2_2_0 * 100, teamName: team2Name }
  ];
}

/**
 * Calculate BO5 series scenarios
 * 
 * Scenarios:
 * - Team A 3-0: P(M1_A) × P(M2_A) × P(M3_A)
 * - Team A 3-1: P(win 3 of first 4, lose 1) × P(M5_A if needed)
 * - Team A 3-2: P(1-1 or 2-2 after 4) × P(M5_A)
 * - Team B 3-2, 3-1, 3-0: Mirror logic
 */
function calculateBO5Scenarios(
  team1Name: string,
  team2Name: string,
  mapProbs: Array<{ team1: number; team2: number }>
): SeriesScenario[] {
  // Convert percentages to decimals (0-1)
  const p1 = mapProbs.map(m => m.team1 / 100);
  const p2 = mapProbs.map(m => m.team2 / 100);

  // Team A 3-0: Win first 3 maps
  const team1_3_0 = p1[0] * p1[1] * p1[2];

  // Team A 3-1: Win 3 of first 4 maps (4 combinations)
  const team1_3_1 = 
    (p2[0] * p1[1] * p1[2] * p1[3]) +  // Lose map 1
    (p1[0] * p2[1] * p1[2] * p1[3]) +  // Lose map 2
    (p1[0] * p1[1] * p2[2] * p1[3]) +  // Lose map 3
    (p1[0] * p1[1] * p1[2] * p2[3]);   // Lose map 4

  // Team A 3-2: 2-2 after 4 maps, win map 5 (6 combinations to reach 2-2)
  const team1_3_2 = (
    (p1[0] * p1[1] * p2[2] * p2[3]) +  // Win 1,2 lose 3,4
    (p1[0] * p2[1] * p1[2] * p2[3]) +  // Win 1,3 lose 2,4
    (p1[0] * p2[1] * p2[2] * p1[3]) +  // Win 1,4 lose 2,3
    (p2[0] * p1[1] * p1[2] * p2[3]) +  // Win 2,3 lose 1,4
    (p2[0] * p1[1] * p2[2] * p1[3]) +  // Win 2,4 lose 1,3
    (p2[0] * p2[1] * p1[2] * p1[3])    // Win 3,4 lose 1,2
  ) * p1[4];

  // Team B scenarios (mirror logic)
  const team2_3_0 = p2[0] * p2[1] * p2[2];
  const team2_3_1 = 
    (p1[0] * p2[1] * p2[2] * p2[3]) +
    (p2[0] * p1[1] * p2[2] * p2[3]) +
    (p2[0] * p2[1] * p1[2] * p2[3]) +
    (p2[0] * p2[1] * p2[2] * p1[3]);
  const team2_3_2 = (
    (p2[0] * p2[1] * p1[2] * p1[3]) +
    (p2[0] * p1[1] * p2[2] * p1[3]) +
    (p2[0] * p1[1] * p1[2] * p2[3]) +
    (p1[0] * p2[1] * p2[2] * p1[3]) +
    (p1[0] * p2[1] * p1[2] * p2[3]) +
    (p1[0] * p1[1] * p2[2] * p2[3])
  ) * p2[4];

  // Return scenarios (outcome shows score from team1 perspective)
  return [
    { outcome: '3-0', probability: team1_3_0 * 100, teamName: team1Name },
    { outcome: '3-1', probability: team1_3_1 * 100, teamName: team1Name },
    { outcome: '3-2', probability: team1_3_2 * 100, teamName: team1Name },
    { outcome: '2-3', probability: team2_3_2 * 100, teamName: team2Name },
    { outcome: '1-3', probability: team2_3_1 * 100, teamName: team2Name },
    { outcome: '0-3', probability: team2_3_0 * 100, teamName: team2Name }
  ];
}

/**
 * Main series prediction function
 */
export async function predictSeries(
  team1: TeamWithTIR,
  team2: TeamWithTIR,
  team1Players: PlayerWithPIV[],
  team2Players: PlayerWithPIV[],
  seriesFormat: 'BO1' | 'BO3' | 'BO5',
  maps: string[]
): Promise<SeriesPredictionResponse> {
  console.log(`📊 Series prediction: ${team1.name} vs ${team2.name} (${seriesFormat})`);
  console.log(`📍 Maps: ${maps.join(', ')}`);

  // Validate map count
  const expectedMaps = seriesFormat === 'BO1' ? 1 : seriesFormat === 'BO3' ? 3 : 5;
  if (maps.length !== expectedMaps) {
    throw new Error(`${seriesFormat} requires ${expectedMaps} map(s), but ${maps.length} provided`);
  }

  // Get full predictions for each map (preserve all analysis data)
  const fullMapPredictions = await Promise.all(
    maps.map(async (mapName) => {
      const prediction = await predictMatch(team1, team2, team1Players, team2Players, mapName);
      return prediction;
    })
  );

  // Extract map predictions with enriched data including full factors
  const mapPredictions = fullMapPredictions.map((prediction) => ({
    mapName: prediction.mapName || 'Unknown',
    team1Probability: prediction.team1WinProbability,
    team2Probability: prediction.team2WinProbability,
    confidence: prediction.confidence,
    insights: prediction.insights,
    factors: prediction.factors
  }));

  // Calculate series scenarios
  let scenarios: SeriesScenario[];
  
  if (seriesFormat === 'BO1') {
    // BO1 is just the single map prediction (outcome shows score from team1 perspective)
    scenarios = [
      { outcome: '1-0', probability: mapPredictions[0].team1Probability, teamName: team1.name },
      { outcome: '0-1', probability: mapPredictions[0].team2Probability, teamName: team2.name }
    ];
  } else if (seriesFormat === 'BO3') {
    const mapProbs = mapPredictions.map(m => ({ team1: m.team1Probability, team2: m.team2Probability }));
    scenarios = calculateBO3Scenarios(team1.name, team2.name, mapProbs);
  } else {
    const mapProbs = mapPredictions.map(m => ({ team1: m.team1Probability, team2: m.team2Probability }));
    scenarios = calculateBO5Scenarios(team1.name, team2.name, mapProbs);
  }

  // Find most likely outcome
  const mostLikelyOutcome = scenarios.reduce((max, scenario) => 
    scenario.probability > max.probability ? scenario : max
  );

  // Extract team analysis from first map prediction (deficiencies/strengths are team-level)
  const firstPrediction = fullMapPredictions[0];
  
  // Aggregate insights from all maps
  const allInsights: string[] = [];
  fullMapPredictions.forEach((pred, index) => {
    const mapName = maps[index].replace('de_', '').charAt(0).toUpperCase() + maps[index].replace('de_', '').slice(1);
    pred.insights.forEach(insight => {
      if (seriesFormat === 'BO1') {
        allInsights.push(insight);
      } else {
        allInsights.push(`${mapName}: ${insight}`);
      }
    });
  });

  // Calculate overall confidence based on individual map confidences
  const confidenceLevels = mapPredictions.map(m => m.confidence);
  const highCount = confidenceLevels.filter(c => c === 'high').length;
  const mediumCount = confidenceLevels.filter(c => c === 'medium').length;
  let overallConfidence: 'low' | 'medium' | 'high';
  
  if (highCount >= mapPredictions.length / 2) {
    overallConfidence = 'high';
  } else if (highCount + mediumCount >= mapPredictions.length / 2) {
    overallConfidence = 'medium';
  } else {
    overallConfidence = 'low';
  }

  return {
    team1Name: team1.name,
    team2Name: team2.name,
    seriesFormat,
    maps,
    scenarios,
    mostLikelyOutcome,
    mapPredictions,
    confidence: overallConfidence,
    insights: allInsights.slice(0, 5),
    team1Deficiencies: firstPrediction.team1Deficiencies,
    team2Deficiencies: firstPrediction.team2Deficiencies,
    team1MapPerformance: firstPrediction.team1MapPerformance,
    team2MapPerformance: firstPrediction.team2MapPerformance,
    team1MatchHistory: firstPrediction.team1MatchHistory,
    team2MatchHistory: firstPrediction.team2MatchHistory
  };
}
