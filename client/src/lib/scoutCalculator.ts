import { PlayerRole } from "@shared/types";

// Updated interface to match current live data structure
export interface PlayerWithCurrentData {
  id: string;
  name: string;
  team: string;
  role: PlayerRole;
  tRole: PlayerRole;
  ctRole: PlayerRole;
  isIGL: boolean;
  piv: number;
  tPIV: number;
  ctPIV: number;
  kd: number;
  primaryMetric: {
    name: string;
    value: number;
  };
  rawStats?: any;
  metrics?: any;
}

export interface TeamWithCurrentData {
  name: string;
  tir: number;
  players: PlayerWithCurrentData[];
  synergyFactor: number;
  averagePIV?: number;
}

/**
 * Interface for player scout data with metrics relevant to team chemistry
 */
export interface PlayerScoutData {
  scoutMetrics: {
    // Overall score from 0-100 for this player's fit with the team
    overall: number;
    
    // Score from 0-100 for this player's role fit
    roleScore: number;
    
    // Score from 0-100 for this player's synergy with team
    synergy: number;
    
    // Score from 0-100 for this player's consistency
    consistency: number;
    
    // Score from 0-100 for this player's statistical performance
    performance: number;
  };
  
  // Side-specific PIV values from enhanced API
  tSidePIV?: number;
  ctSidePIV?: number;
  
  // Dynamic metrics structure matching enhanced API response
  dynamicMetrics?: {
    clutchRating?: number;
    multiKillFactor?: number;
    economicImpact?: number;
    utilityUsage?: number;
    consistencyIndex?: number;
    momentumFactor?: number;
  };
}

/**
 * Interface for role complementary scores
 */
interface RoleComplement {
  [key: string]: {
    [key: string]: number; // Score from 0-100
  }
}

/**
 * Define role complementary matrix - which roles work well together
 * Higher values indicate better synergy between roles
 */
const roleComplementMatrix: RoleComplement = {
  [PlayerRole.IGL]: {
    [PlayerRole.AWP]: 85,
    [PlayerRole.Support]: 75,
    [PlayerRole.Spacetaker]: 80,
    [PlayerRole.Lurker]: 70,
    [PlayerRole.Anchor]: 65,
    [PlayerRole.Rotator]: 60,
  },
  [PlayerRole.AWP]: {
    [PlayerRole.IGL]: 85,
    [PlayerRole.Support]: 90,
    [PlayerRole.Spacetaker]: 75,
    [PlayerRole.Lurker]: 60,
    [PlayerRole.Anchor]: 80,
    [PlayerRole.Rotator]: 70,
  },
  [PlayerRole.Support]: {
    [PlayerRole.IGL]: 75,
    [PlayerRole.AWP]: 90,
    [PlayerRole.Spacetaker]: 95,
    [PlayerRole.Lurker]: 65,
    [PlayerRole.Anchor]: 60,
    [PlayerRole.Rotator]: 65,
  },
  [PlayerRole.Spacetaker]: {
    [PlayerRole.IGL]: 80,
    [PlayerRole.AWP]: 75,
    [PlayerRole.Support]: 95,
    [PlayerRole.Lurker]: 85,
    [PlayerRole.Anchor]: 55,
    [PlayerRole.Rotator]: 60,
  },
  [PlayerRole.Lurker]: {
    [PlayerRole.IGL]: 70,
    [PlayerRole.AWP]: 60,
    [PlayerRole.Support]: 65,
    [PlayerRole.Spacetaker]: 85,
    [PlayerRole.Anchor]: 50,
    [PlayerRole.Rotator]: 55,
  },
  [PlayerRole.Anchor]: {
    [PlayerRole.IGL]: 65,
    [PlayerRole.AWP]: 80,
    [PlayerRole.Support]: 60,
    [PlayerRole.Spacetaker]: 55,
    [PlayerRole.Lurker]: 50,
    [PlayerRole.Rotator]: 90,
  },
  [PlayerRole.Rotator]: {
    [PlayerRole.IGL]: 60,
    [PlayerRole.AWP]: 70,
    [PlayerRole.Support]: 65,
    [PlayerRole.Spacetaker]: 60,
    [PlayerRole.Lurker]: 55,
    [PlayerRole.Anchor]: 90,
  },
};

/**
 * Calculate scout metrics for a player in the context of a specific team
 * @param player The player to evaluate
 * @param team The team context for evaluation
 * @param allPlayers All players in the database for relative comparisons
 * @returns PlayerScoutData with calculated metrics
 */
export function calculatePlayerScoutData(
  player: PlayerWithCurrentData, 
  team: TeamWithCurrentData | null,
  allPlayers: PlayerWithCurrentData[]
): PlayerScoutData {
  // Set default metrics for a new player
  const defaultScoutMetrics = {
    overall: 50,
    roleScore: 50,
    synergy: 50,
    consistency: 50,
    performance: 50,
  };
  
  // If no team context is provided, return default metrics
  if (!team) {
    return { scoutMetrics: defaultScoutMetrics };
  }
  
  // Calculate role score based on player's primary role and PIV
  const roleScore = calculateRoleScore(player, team);
  
  // Calculate synergy with the team's existing players
  const synergy = calculateTeamSynergy(player, team, allPlayers);
  
  // Calculate consistency from ICF metrics
  const consistency = calculateConsistency(player);
  
  // Calculate performance score (K/D, ADR, KAST, etc)
  const performance = calculatePerformance(player, allPlayers);
  
  // Calculate overall score as weighted average of the component scores
  const overall = calculateOverallScore(roleScore, synergy, consistency, performance);
  
  return {
    scoutMetrics: {
      overall,
      roleScore,
      synergy,
      consistency,
      performance
    },
    // Include side-specific PIV data from enhanced API
    tSidePIV: player.tSidePIV || player.tPIV,
    ctSidePIV: player.ctSidePIV || player.ctPIV,
    
    // Include dynamic metrics from enhanced API if available
    dynamicMetrics: {
      clutchRating: player.metrics?.clutchRating,
      multiKillFactor: player.metrics?.multiKillFactor,
      economicImpact: player.metrics?.economicImpact,
      utilityUsage: player.metrics?.utilityUsage,
      consistencyIndex: player.metrics?.consistencyIndex,
      momentumFactor: player.metrics?.momentumFactor
    }
  };
}

/**
 * Calculate how well the player's role fits with the team's needs
 */
function calculateRoleScore(player: PlayerWithCurrentData, team: TeamWithCurrentData): number {
  // Get existing team roles
  const teamRoles = team.players.map(p => p.role);
  
  // Base score using authentic PIV data (scale from 0-2 PIV range to 30-100 score)
  const baseScore = Math.min(100, Math.max(30, (player.piv * 35) + 30));
  
  // Check if team already has player's role
  const hasRole = teamRoles.includes(player.role);
  
  // Check if team already has enough players with the role
  const roleCount = teamRoles.filter(r => r === player.role).length;
  
  // Adjust score based on role uniqueness
  let roleUniquenessModifier = 1.0;
  
  // Every team needs one IGL
  if (player.role === PlayerRole.IGL && !teamRoles.includes(PlayerRole.IGL)) {
    roleUniquenessModifier = 1.5;
  }
  // Every team needs one AWP
  else if (player.role === PlayerRole.AWP && !teamRoles.includes(PlayerRole.AWP)) {
    roleUniquenessModifier = 1.4;
  }
  // Every team needs 1-2 entry players
  else if (player.role === PlayerRole.Spacetaker && roleCount < 2) {
    roleUniquenessModifier = 1.3;
  }
  // Need 1-2 support players
  else if (player.role === PlayerRole.Support && roleCount < 2) {
    roleUniquenessModifier = 1.2;
  }
  // Lurkers are good but not essential in high numbers
  else if (player.role === PlayerRole.Lurker && roleCount < 1) {
    roleUniquenessModifier = 1.1;
  }
  // Penalize for role redundancy
  else if (hasRole && roleCount >= 2) {
    roleUniquenessModifier = 0.7;
  }
  
  // Calculate final score
  const finalScore = Math.min(100, Math.max(0, baseScore * roleUniquenessModifier));
  
  return finalScore;
}

/**
 * Calculate synergy between player and existing team members
 */
function calculateTeamSynergy(
  player: PlayerWithCurrentData, 
  team: TeamWithCurrentData,
  allPlayers: PlayerWithCurrentData[]
): number {
  // If player is already on the team, use team TIR and player PIV for synergy
  if (player.team === team.name) {
    // Higher TIR teams have better internal synergy
    const tirBonus = Math.min(25, team.tir / 4);
    const pivBonus = Math.min(25, player.piv * 12.5);
    return Math.min(100, 50 + tirBonus + pivBonus);
  }
  
  // Calculate role compatibility with existing players
  let totalCompatibility = 0;
  let compatibilityCount = 0;
  
  for (const teamPlayer of team.players) {
    const compatibility = getRoleCompatibility(player.role, teamPlayer.role);
    
    totalCompatibility += compatibility;
    compatibilityCount++;
  }
  
  // Average compatibility score (0-100)
  const avgCompatibility = compatibilityCount > 0 
    ? totalCompatibility / compatibilityCount 
    : 60; // Default for empty team
  
  // Factor in player's relative PIV compared to team average using authentic data
  const teamAvgPIV = team.averagePIV || (team.players.reduce((sum, p) => sum + p.piv, 0) / team.players.length);
  const pivRatio = teamAvgPIV > 0 ? player.piv / teamAvgPIV : 1;
  
  // Calculate PIV modifier - bonus for higher PIV than team average
  const pivModifier = Math.min(1.3, Math.max(0.7, pivRatio));
  
  // Add TIR-based team synergy factor
  const tirSynergyBonus = Math.min(10, team.synergyFactor * 10);
  
  // Calculate final synergy score with TIR integration
  const synergyScore = Math.min(100, (avgCompatibility * pivModifier) + tirSynergyBonus);
  
  return synergyScore;
}

/**
 * Get role compatibility score between two roles
 */
function getRoleCompatibility(role1: PlayerRole, role2: PlayerRole): number {
  // Check if roles are defined in our matrix
  if (roleComplementMatrix[role1] && roleComplementMatrix[role1][role2]) {
    return roleComplementMatrix[role1][role2];
  }
  
  // Default compatibility if not specified
  return 50;
}

/**
 * Calculate consistency score based on player metrics
 */
function calculateConsistency(player: PlayerWithCurrentData): number {
  // Use the ICF (Individual Consistency Factor) if available from current metrics
  if (player.metrics && player.metrics.icf) {
    // Check if it's an object with value property (ICFMetric)
    if (typeof player.metrics.icf === 'object' && 'value' in player.metrics.icf) {
      // Scale ICF value (typically 0-1) to a 0-100 score
      return Math.min(100, Math.max(0, player.metrics.icf.value * 100));
    } 
    // Or if it's just a number
    else if (typeof player.metrics.icf === 'number') {
      return Math.min(100, Math.max(0, player.metrics.icf * 100));
    }
  }
  
  // Use authentic PIV side consistency - lower variance between T/CT sides indicates consistency
  const sideDifference = Math.abs(player.tPIV - player.ctPIV);
  const consistencyFromSides = Math.max(0, 100 - (sideDifference * 50));
  
  // Factor in K/D ratio for performance consistency
  const kdConsistency = player.kd ? Math.min(100, Math.max(0, (player.kd - 0.7) * 50)) : 50;
  
  // Combine metrics (70% side consistency, 30% K/D consistency)
  return Math.round((consistencyFromSides * 0.7) + (kdConsistency * 0.3));
}

/**
 * Calculate performance score based on player stats relative to all players
 */
function calculatePerformance(player: PlayerWithCurrentData, allPlayers: PlayerWithCurrentData[]): number {
  // Use authentic PIV score as primary performance metric (scale 0-2 PIV to 0-100)
  const pivScore = Math.min(100, Math.max(0, player.piv * 50));
  
  // Calculate relative PIV ranking among all players
  const sortedByPIV = allPlayers.map(p => p.piv).sort((a, b) => b - a);
  const pivRank = sortedByPIV.indexOf(player.piv);
  const pivPercentile = ((allPlayers.length - pivRank) / allPlayers.length) * 100;
  
  // Add bonus for high K/D relative to other players
  const maxKD = Math.max(...allPlayers.map(p => p.kd || 0));
  const kdRelativeScore = maxKD > 0 ? (player.kd / maxKD) * 100 : 50;
  
  // Primary metric contribution (specific to role/performance type)
  const primaryMetricScore = Math.min(100, Math.max(0, player.primaryMetric.value * 100));
  
  // Calculate combined score: 50% PIV, 25% PIV percentile, 15% K/D, 10% primary metric
  const combinedScore = (pivScore * 0.5) + (pivPercentile * 0.25) + (kdRelativeScore * 0.15) + (primaryMetricScore * 0.1);
  
  return Math.min(100, Math.max(0, Math.round(combinedScore)));
}

/**
 * Calculate overall score as weighted average of component scores
 */
function calculateOverallScore(
  roleScore: number, 
  synergy: number, 
  consistency: number, 
  performance: number
): number {
  // Weights for different components
  const weights = {
    roleScore: 0.35,
    synergy: 0.25,
    consistency: 0.15,
    performance: 0.25
  };
  
  // Calculate weighted score
  const overall = (
    (roleScore * weights.roleScore) +
    (synergy * weights.synergy) +
    (consistency * weights.consistency) +
    (performance * weights.performance)
  );
  
  return Math.round(overall);
}