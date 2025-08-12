/**
 * TIR Weighting Calculations - Core Team Impact Rating Logic
 * 
 * Implements the complete 3-step TIR Master Formula using dynamic weightings:
 * Step 1: Base_TIR = Σ(Individual_PIV × Role_Synergy_Coefficients)
 * Step 2: Economic_TIR = Base_TIR × (0.9 + Economic_Efficiency × 0.2)
 * Step 3: Final_TIR = Economic_TIR × Anti_Synergy_Penalties
 */

import { getCurrentTIRWeightings, type TIRComponentWeights } from './tirWeightings.js';

// Player data interface for TIR calculations
export interface TIRPlayerData {
  id: string;
  name: string;
  finalPIV: number;
  role: string;
  // Trade network data
  trade_kills: number;
  trade_deaths: number;
  // Utility coordination data
  assisted_flashes: number;
  total_flashes: number;
}

// Team-level aggregated data for TIR calculation
export interface TIRTeamData {
  name: string;
  players: TIRPlayerData[];
  // Economic performance data
  pistol_wins: number;
  pistol_total: number;
  full_buy_wins: number;
  full_buy_total: number;
  total_rounds: number;
}

// TIR calculation result
export interface TIRCalculationResult {
  teamName: string;
  // Step 1: Base TIR components
  individualPIVSum: number;
  tradeNetworkEfficiency: number;
  utilityCoordination: number;
  roleBalance: number;
  baseTIR: number;
  // Step 2: Economic TIR
  economicEfficiency: number;
  economicTIR: number;
  // Step 3: Final TIR with penalties
  antiSynergyPenalties: number;
  finalTIR: number;
  // Final scaled result (0-100)
  finalTIRScaled: number;
  // Debug information
  calculationDetails: {
    roleDistribution: Record<string, number>;
    synergyMultipliers: Record<string, number>;
    penaltiesApplied: string[];
    weightingsUsed: TIRComponentWeights;
  };
}

/**
 * Step 1: Calculate Base TIR using weighted components
 */
export function calculateBaseTIR(teamData: TIRTeamData, weights: TIRComponentWeights): {
  individualPIVSum: number;
  tradeNetworkEfficiency: number;
  utilityCoordination: number;
  roleBalance: number;
  baseTIR: number;
} {
  // Individual PIV Aggregation
  const individualPIVSum = teamData.players.reduce((sum, player) => sum + player.finalPIV, 0);
  
  // Trade Network Efficiency: team_trade_kills / team_total_deaths
  const totalTradeKills = teamData.players.reduce((sum, player) => sum + player.trade_kills, 0);
  const totalDeaths = teamData.players.reduce((sum, player) => sum + player.trade_deaths, 0);
  const tradeNetworkEfficiency = totalDeaths > 0 ? totalTradeKills / totalDeaths : 0;
  
  // Utility Coordination: assisted_flashes / total_flashes
  const totalAssistedFlashes = teamData.players.reduce((sum, player) => sum + player.assisted_flashes, 0);
  const totalFlashes = teamData.players.reduce((sum, player) => sum + player.total_flashes, 0);
  const utilityCoordination = totalFlashes > 0 ? totalAssistedFlashes / totalFlashes : 0;
  
  // Role Balance: Calculate role distribution quality
  const roleDistribution = getRoleDistribution(teamData.players);
  const roleBalance = calculateRoleBalance(roleDistribution);
  
  // Apply role synergy coefficients if enabled
  let adjustedPIVSum = individualPIVSum;
  if (weights.roleSynergyEnabled) {
    adjustedPIVSum = applyRoleSynergyCoefficients(teamData.players, individualPIVSum, weights);
  }
  
  // Calculate Base TIR using weighted components (normalize to 0-10 scale)
  const baseTIR = (
    (adjustedPIVSum * weights.individualPIVWeight / 100) +
    (tradeNetworkEfficiency * 10 * weights.tradeNetworkWeight / 100) +
    (utilityCoordination * 10 * weights.utilityCoordinationWeight / 100) +
    (roleBalance * 10 * weights.roleBalanceWeight / 100)
  ) / 10; // Normalize to approximate 0-1 range
  
  return {
    individualPIVSum: adjustedPIVSum,
    tradeNetworkEfficiency,
    utilityCoordination,
    roleBalance,
    baseTIR
  };
}

/**
 * Step 2: Apply Economic Performance Modifier
 */
export function calculateEconomicTIR(baseTIR: number, teamData: TIRTeamData, weights: TIRComponentWeights): {
  economicEfficiency: number;
  economicTIR: number;
} {
  if (!weights.economicModifierEnabled) {
    return {
      economicEfficiency: 1.0,
      economicTIR: baseTIR
    };
  }
  
  // Pistol round performance
  const pistolPerformance = teamData.pistol_total > 0 
    ? teamData.pistol_wins / teamData.pistol_total 
    : 0.5; // Default if no pistol data
    
  // Full buy round performance  
  const buyPerformance = teamData.full_buy_total > 0
    ? teamData.full_buy_wins / teamData.full_buy_total
    : 0.5; // Default if no buy data
    
  // Combined economic efficiency
  const economicEfficiency = (
    pistolPerformance * weights.pistolRoundWeight +
    buyPerformance * weights.buyRoundWeight
  );
  
  // Apply economic modifier: Base_TIR × (0.9 + Economic_Efficiency × 0.2)
  const economicTIR = baseTIR * (
    weights.economicBaseMultiplier + 
    (economicEfficiency * weights.economicEfficiencyMultiplier)
  );
  
  return {
    economicEfficiency,
    economicTIR
  };
}

/**
 * Step 3: Apply Anti-Synergy Penalties
 */
export function calculateFinalTIR(economicTIR: number, teamData: TIRTeamData, weights: TIRComponentWeights): {
  antiSynergyPenalties: number;
  finalTIR: number;
  penaltiesApplied: string[];
} {
  let penaltyMultiplier = 1.0;
  const penaltiesApplied: string[] = [];
  
  if (!weights.antiSynergyEnabled) {
    return {
      antiSynergyPenalties: penaltyMultiplier,
      finalTIR: economicTIR,
      penaltiesApplied
    };
  }
  
  const roleDistribution = getRoleDistribution(teamData.players);
  
  // Check for missing critical roles
  if (roleDistribution['IGL'] === 0) {
    penaltyMultiplier *= weights.noIGLPenalty;
    penaltiesApplied.push(`No IGL (×${weights.noIGLPenalty})`);
  }
  
  if (roleDistribution['AWP'] === 0) {
    penaltyMultiplier *= weights.missingAWPPenalty;
    penaltiesApplied.push(`Missing AWP (×${weights.missingAWPPenalty})`);
  }
  
  if (roleDistribution['Anchor'] === 0) {
    penaltyMultiplier *= weights.missingAnchorPenalty;
    penaltiesApplied.push(`Missing Anchor (×${weights.missingAnchorPenalty})`);
  }
  
  if (roleDistribution['Spacetaker'] === 0) {
    penaltyMultiplier *= weights.missingSpacetakerPenalty;
    penaltiesApplied.push(`Missing Spacetaker (×${weights.missingSpacetakerPenalty})`);
  }
  
  const finalTIR = economicTIR * penaltyMultiplier;
  
  return {
    antiSynergyPenalties: penaltyMultiplier,
    finalTIR,
    penaltiesApplied
  };
}

/**
 * Complete TIR Calculation - Master Function
 */
export function calculateTeamTIR(teamData: TIRTeamData, customWeights?: TIRComponentWeights): TIRCalculationResult {
  const weights = customWeights || getCurrentTIRWeightings();
  
  console.log(`🎯 Calculating TIR for ${teamData.name} with ${teamData.players.length} players`);
  
  // Step 1: Base TIR
  const baseResult = calculateBaseTIR(teamData, weights);
  
  // Step 2: Economic TIR
  const economicResult = calculateEconomicTIR(baseResult.baseTIR, teamData, weights);
  
  // Step 3: Final TIR with penalties
  const finalResult = calculateFinalTIR(economicResult.economicTIR, teamData, weights);
  
  // Scale to 0-100 range
  const finalTIRScaled = (finalResult.finalTIR / weights.finalTIRScaleDivisor) * weights.tirScaleMultiplier;
  
  // Build role distribution for debug info
  const roleDistribution = getRoleDistribution(teamData.players);
  
  console.log(`🎯 TIR result for ${teamData.name}: Base=${baseResult.baseTIR.toFixed(3)} Economic=${economicResult.economicTIR.toFixed(3)} Final=${finalResult.finalTIR.toFixed(3)} Scaled=${finalTIRScaled.toFixed(1)}`);
  
  return {
    teamName: teamData.name,
    individualPIVSum: baseResult.individualPIVSum,
    tradeNetworkEfficiency: baseResult.tradeNetworkEfficiency,
    utilityCoordination: baseResult.utilityCoordination,
    roleBalance: baseResult.roleBalance,
    baseTIR: baseResult.baseTIR,
    economicEfficiency: economicResult.economicEfficiency,
    economicTIR: economicResult.economicTIR,
    antiSynergyPenalties: finalResult.antiSynergyPenalties,
    finalTIR: finalResult.finalTIR,
    finalTIRScaled: Math.max(0, Math.min(100, finalTIRScaled)), // Clamp to 0-100
    calculationDetails: {
      roleDistribution,
      synergyMultipliers: {}, // TODO: Add specific synergy multipliers applied
      penaltiesApplied: finalResult.penaltiesApplied,
      weightingsUsed: weights
    }
  };
}

/**
 * Helper: Get role distribution from team players
 */
function getRoleDistribution(players: TIRPlayerData[]): Record<string, number> {
  const distribution: Record<string, number> = {
    'IGL': 0,
    'AWP': 0,
    'Spacetaker': 0,
    'Lurker': 0,
    'Anchor': 0,
    'Support': 0,
    'Rotator': 0
  };
  
  players.forEach(player => {
    if (distribution.hasOwnProperty(player.role)) {
      distribution[player.role]++;
    }
  });
  
  return distribution;
}

/**
 * Helper: Calculate role balance quality (0-1 scale)
 */
function calculateRoleBalance(roleDistribution: Record<string, number>): number {
  const idealDistribution = {
    'IGL': 1,
    'AWP': 1,
    'Spacetaker': 1,
    'Anchor': 1,
    'Support': 1
  };
  
  let balanceScore = 0;
  let totalRoles = 0;
  
  Object.entries(idealDistribution).forEach(([role, ideal]) => {
    const actual = roleDistribution[role] || 0;
    const roleScore = Math.min(actual / ideal, 1); // Perfect = 1, missing = 0
    balanceScore += roleScore;
    totalRoles++;
  });
  
  return balanceScore / totalRoles; // Average role coverage (0-1)
}

/**
 * Helper: Apply role synergy coefficients to PIV sum
 */
function applyRoleSynergyCoefficients(players: TIRPlayerData[], pivSum: number, weights: TIRComponentWeights): number {
  const roles = players.map(p => p.role);
  let synergyMultiplier = 1.0;
  
  // Check for high-synergy role combinations
  if (roles.includes('Spacetaker') && roles.includes('Support')) {
    synergyMultiplier *= weights.spacetakerSupportSynergy;
  }
  
  if (roles.includes('AWP') && roles.includes('Spacetaker')) {
    synergyMultiplier *= weights.awpSpacetakerSynergy;
  }
  
  if (roles.includes('Anchor') && roles.includes('IGL')) {
    synergyMultiplier *= weights.anchorIGLSynergy;
  }
  
  if (roles.includes('IGL') && roles.includes('Support')) {
    synergyMultiplier *= weights.iglSupportSynergy;
  }
  
  return pivSum * synergyMultiplier;
}