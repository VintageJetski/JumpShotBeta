import { PlayerWithPIV, PlayerRole, TeamWithTIR } from "@shared/schema";
import { calculateAuthenticPIV, calculateSidePIV, validateAuthenticMetrics } from "./authenticPIVCalculator";
import { calculateTeamTIR } from "./authenticTIRCalculator";

/**
 * Enhanced Analytics Engine using authentic algorithms
 * Integrates authentic PIV and TIR calculations with existing data pipeline
 */

export interface EnhancedPlayerData extends PlayerWithPIV {
  authenticPIV: number;
  tSidePIV: number;
  ctSidePIV: number;
  authenticMetricsAvailable: boolean;
  tirContribution: number;
}

export interface EnhancedTeamData extends TeamWithTIR {
  authenticTIR: number;
  tirScale100: number;
  archetypeAnalysis: {
    archetype: string;
    synergyScore: number;
    roleDistribution: Record<string, number>;
    missingCriticalRoles: PlayerRole[];
  };
  economicMetrics: {
    economicEfficiency: number;
    pistolRoundPerformance: number;
    fullBuyEffectiveness: number;
  };
}

/**
 * Enhanced player analytics with authentic calculations
 */
export function enhancePlayerAnalytics(
  players: PlayerWithPIV[],
  extendedStats?: Map<string, any> // Additional authentic data from extended CSV
): EnhancedPlayerData[] {
  return players.map(player => {
    const extendedData = extendedStats?.get(player.id) || {};
    const hasAuthenticMetrics = validateAuthenticMetrics(extendedData);
    
    let authenticPIV = player.piv; // Fallback to existing PIV
    let tSidePIV = player.tPIV || player.piv;
    let ctSidePIV = player.ctPIV || player.piv;

    // Calculate authentic PIV if extended data is available
    if (hasAuthenticMetrics) {
      try {
        authenticPIV = calculateAuthenticPIV(extendedData, player.role, player.secondaryRole);
        tSidePIV = calculateSidePIV(extendedData, player.role, 'T');
        ctSidePIV = calculateSidePIV(extendedData, player.role, 'CT');
      } catch (error) {
        console.warn(`Failed to calculate authentic PIV for ${player.name}:`, error);
      }
    }

    // Calculate TIR contribution (individual impact on team strength)
    const tirContribution = calculateTIRContribution(authenticPIV, player.role);

    return {
      ...player,
      authenticPIV,
      tSidePIV,
      ctSidePIV,
      authenticMetricsAvailable: hasAuthenticMetrics,
      tirContribution,
      piv: authenticPIV // Override with authentic PIV
    };
  });
}

/**
 * Enhanced team analytics with compositional coherence
 */
export function enhanceTeamAnalytics(
  teams: TeamWithTIR[],
  enhancedPlayers: EnhancedPlayerData[]
): EnhancedTeamData[] {
  return teams.map(team => {
    const teamPlayers = enhancedPlayers.filter(p => p.team === team.name);
    
    if (teamPlayers.length === 0) {
      return {
        ...team,
        authenticTIR: team.tir,
        tirScale100: 0,
        archetypeAnalysis: {
          archetype: 'Unknown',
          synergyScore: 0,
          roleDistribution: {},
          missingCriticalRoles: []
        },
        economicMetrics: {
          economicEfficiency: 0,
          pistolRoundPerformance: 0,
          fullBuyEffectiveness: 0
        }
      };
    }

    // Calculate authentic TIR using new algorithm
    const tirResults = calculateTeamTIR(teamPlayers);
    
    // Enhanced economic metrics (placeholder for future round data integration)
    const economicMetrics = calculateEconomicMetrics(teamPlayers);

    return {
      ...team,
      authenticTIR: tirResults.tir,
      tirScale100: tirResults.tirScale100,
      tir: tirResults.tirScale100, // Use 0-100 scale as primary TIR
      archetypeAnalysis: {
        archetype: tirResults.analysis.archetype,
        synergyScore: tirResults.breakdown.synergyCoefficient,
        roleDistribution: tirResults.analysis.roleDistribution,
        missingCriticalRoles: tirResults.analysis.missingRoles
      },
      economicMetrics,
      // Update core team metrics
      avgPIV: teamPlayers.reduce((sum, p) => sum + p.authenticPIV, 0) / teamPlayers.length,
      sumPIV: teamPlayers.reduce((sum, p) => sum + p.authenticPIV, 0),
      synergy: tirResults.breakdown.synergyCoefficient,
      topPlayer: {
        name: teamPlayers.reduce((top, p) => p.authenticPIV > top.authenticPIV ? p : top).name,
        piv: Math.max(...teamPlayers.map(p => p.authenticPIV))
      }
    };
  });
}

/**
 * Calculate individual TIR contribution based on role and PIV
 */
function calculateTIRContribution(piv: number, role: PlayerRole): number {
  // Role multipliers for TIR contribution
  const roleMultipliers = {
    [PlayerRole.IGL]: 1.15, // IGLs have higher team impact
    [PlayerRole.AWP]: 1.10,  // AWPers create openings
    [PlayerRole.Spacetaker]: 1.08, // Entry fraggers enable executes
    [PlayerRole.Support]: 1.05, // Support enables team play
    [PlayerRole.Anchor]: 1.03, // Anchors provide stability
    [PlayerRole.Lurker]: 1.02, // Lurkers provide info/flanks
    [PlayerRole.Rotator]: 1.02
  };

  const multiplier = roleMultipliers[role] || 1.0;
  return piv * multiplier;
}

/**
 * Calculate economic metrics (enhanced with future round data)
 */
function calculateEconomicMetrics(players: EnhancedPlayerData[]): {
  economicEfficiency: number;
  pistolRoundPerformance: number;
  fullBuyEffectiveness: number;
} {
  // Calculate pistol round performance from raw stats
  const pistolPerformance = players.reduce((sum, p) => {
    const pistolKills = p.rawStats.flashesThrownInPistolRound || 0; // Placeholder
    return sum + pistolKills;
  }, 0) / players.length;

  // Economic efficiency based on utility usage and impact
  const economicEfficiency = players.reduce((sum, p) => {
    const utilityEfficiency = (p.rawStats.totalUtilityThrown || 0) / Math.max(1, p.rawStats.deaths);
    return sum + utilityEfficiency;
  }, 0) / players.length;

  return {
    economicEfficiency: Math.min(100, economicEfficiency * 10), // Scale to 0-100
    pistolRoundPerformance: Math.min(100, pistolPerformance * 20),
    fullBuyEffectiveness: 75 // Placeholder - will be enhanced with CT_buy_type/T_buy_type data
  };
}

/**
 * Generate scouting recommendations based on enhanced analytics
 */
export function generateScoutingRecommendations(
  players: EnhancedPlayerData[],
  targetRole?: PlayerRole,
  minPIV?: number,
  maxPrice?: number
): {
  recommendations: EnhancedPlayerData[];
  analysis: {
    averagePIV: number;
    roleDistribution: Record<string, number>;
    topPerformers: EnhancedPlayerData[];
  };
} {
  let filteredPlayers = players;

  // Apply filters
  if (targetRole) {
    filteredPlayers = filteredPlayers.filter(p => p.role === targetRole);
  }
  
  if (minPIV) {
    filteredPlayers = filteredPlayers.filter(p => p.authenticPIV >= minPIV);
  }

  // Sort by authentic PIV (descending)
  const recommendations = filteredPlayers
    .sort((a, b) => b.authenticPIV - a.authenticPIV)
    .slice(0, 20); // Top 20 recommendations

  // Generate analysis
  const averagePIV = recommendations.reduce((sum, p) => sum + p.authenticPIV, 0) / recommendations.length;
  
  const roleDistribution: Record<string, number> = {};
  Object.values(PlayerRole).forEach(role => {
    roleDistribution[role] = recommendations.filter(p => p.role === role).length;
  });

  const topPerformers = recommendations.slice(0, 5);

  return {
    recommendations,
    analysis: {
      averagePIV: Math.round(averagePIV * 100) / 100,
      roleDistribution,
      topPerformers
    }
  };
}

/**
 * Generate match prediction based on team TIR comparison
 */
export function generateMatchPrediction(
  team1: EnhancedTeamData,
  team2: EnhancedTeamData,
  mapName?: string
): {
  prediction: {
    winner: string;
    confidence: number;
    team1WinProbability: number;
    team2WinProbability: number;
  };
  analysis: {
    tirComparison: {
      team1TIR: number;
      team2TIR: number;
      advantage: string;
    };
    roleMatchups: Array<{
      role: PlayerRole;
      team1Player: string;
      team2Player: string;
      advantage: string;
    }>;
    keyFactors: string[];
  };
} {
  const team1TIR = team1.tirScale100;
  const team2TIR = team2.tirScale100;
  const tirDifference = Math.abs(team1TIR - team2TIR);
  
  // Calculate win probabilities based on TIR difference
  const maxDifference = 30; // Max expected TIR difference
  const tirAdvantage = Math.min(tirDifference / maxDifference, 0.4); // Max 40% advantage from TIR
  
  let team1WinProb = 0.5;
  if (team1TIR > team2TIR) {
    team1WinProb = 0.5 + tirAdvantage;
  } else if (team2TIR > team1TIR) {
    team1WinProb = 0.5 - tirAdvantage;
  }

  const team2WinProb = 1 - team1WinProb;
  const winner = team1WinProb > team2WinProb ? team1.name : team2.name;
  const confidence = Math.abs(team1WinProb - team2WinProb) * 100;

  // Role-by-role matchup analysis
  const roleMatchups = analyzeRoleMatchups(team1, team2);
  
  // Key factors in the matchup
  const keyFactors = generateKeyFactors(team1, team2, tirDifference);

  return {
    prediction: {
      winner,
      confidence: Math.round(confidence),
      team1WinProbability: Math.round(team1WinProb * 100),
      team2WinProbability: Math.round(team2WinProb * 100)
    },
    analysis: {
      tirComparison: {
        team1TIR: Math.round(team1TIR),
        team2TIR: Math.round(team2TIR),
        advantage: team1TIR > team2TIR ? team1.name : team2.name
      },
      roleMatchups,
      keyFactors
    }
  };
}

function analyzeRoleMatchups(team1: EnhancedTeamData, team2: EnhancedTeamData): Array<{
  role: PlayerRole;
  team1Player: string;
  team2Player: string;
  advantage: string;
}> {
  const matchups: Array<{
    role: PlayerRole;
    team1Player: string;
    team2Player: string;
    advantage: string;
  }> = [];

  Object.values(PlayerRole).forEach(role => {
    const team1Player = team1.players.find(p => p.role === role);
    const team2Player = team2.players.find(p => p.role === role);
    
    if (team1Player && team2Player) {
      const advantage = team1Player.piv > team2Player.piv ? team1.name : team2.name;
      matchups.push({
        role,
        team1Player: team1Player.name,
        team2Player: team2Player.name,
        advantage
      });
    }
  });

  return matchups;
}

function generateKeyFactors(team1: EnhancedTeamData, team2: EnhancedTeamData, tirDifference: number): string[] {
  const factors: string[] = [];
  
  if (tirDifference > 15) {
    factors.push(`Significant TIR advantage: ${tirDifference > 0 ? team1.name : team2.name}`);
  }
  
  if (team1.archetypeAnalysis.missingCriticalRoles.length > 0) {
    factors.push(`${team1.name} missing critical roles: ${team1.archetypeAnalysis.missingCriticalRoles.join(', ')}`);
  }
  
  if (team2.archetypeAnalysis.missingCriticalRoles.length > 0) {
    factors.push(`${team2.name} missing critical roles: ${team2.archetypeAnalysis.missingCriticalRoles.join(', ')}`);
  }
  
  if (Math.abs(team1.economicMetrics.economicEfficiency - team2.economicMetrics.economicEfficiency) > 20) {
    const betterEcon = team1.economicMetrics.economicEfficiency > team2.economicMetrics.economicEfficiency ? team1.name : team2.name;
    factors.push(`${betterEcon} has superior economic management`);
  }

  return factors;
}