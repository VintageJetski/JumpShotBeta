import { PlayerRole } from "@shared/types";

// Updated interface to match current live data structure
export interface PlayerWithCurrentData {
  id: string;
  name: string;
  team: string;
  tRole: PlayerRole;
  ctRole: PlayerRole;
  isIGL: boolean;
  piv: number;
  // Side-specific PIV values - both naming conventions for compatibility
  tPIV: number;
  ctPIV: number;
  tSidePIV?: number;  // Alternate field name from API
  ctSidePIV?: number; // Alternate field name from API
  kd: number;
  primaryMetric: {
    name: string;
    value: number;
  };
  rawStats?: any;
  metrics?: any;
  // Clutch performance data
  clutchWins?: number;
  clutchAttempts?: number;
  clutchByScenario?: {
    '1v1': { wins: number; attempts: number; rate: number };
    '1v2': { wins: number; attempts: number; rate: number };
    '1v3': { wins: number; attempts: number; rate: number };
    '1v4+': { wins: number; attempts: number; rate: number };
  };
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
    tSidePIV: player.tPIV,
    ctSidePIV: player.ctPIV,
    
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
  const teamRoles = team.players.map(p => p.tRole);
  
  // Base score using authentic PIV data (scale from 0-2 PIV range to 30-100 score)
  const baseScore = Math.min(100, Math.max(30, (player.piv * 35) + 30));
  
  // Check if team already has player's role
  const hasRole = teamRoles.includes(player.tRole);
  
  // Check if team already has enough players with the role
  const roleCount = teamRoles.filter(r => r === player.tRole).length;
  
  // Adjust score based on role uniqueness
  let roleUniquenessModifier = 1.0;
  
  // Every team needs one IGL
  if (player.tRole === PlayerRole.IGL && !teamRoles.includes(PlayerRole.IGL)) {
    roleUniquenessModifier = 1.5;
  }
  // Every team needs one AWP
  else if (player.tRole === PlayerRole.AWP && !teamRoles.includes(PlayerRole.AWP)) {
    roleUniquenessModifier = 1.4;
  }
  // Every team needs 1-2 entry players
  else if (player.tRole === PlayerRole.Spacetaker && roleCount < 2) {
    roleUniquenessModifier = 1.3;
  }
  // Need 1-2 support players
  else if (player.tRole === PlayerRole.Support && roleCount < 2) {
    roleUniquenessModifier = 1.2;
  }
  // Lurkers are good but not essential in high numbers
  else if (player.tRole === PlayerRole.Lurker && roleCount < 1) {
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
 * Calculate advanced TIR-based team synergy using authentic team style compatibility analysis
 */
function calculateTeamSynergy(
  player: PlayerWithCurrentData, 
  team: TeamWithCurrentData,
  allPlayers: PlayerWithCurrentData[]
): number {
  // If player is already on the team, use sophisticated TIR analysis
  if (player.team === team.name) {
    return calculateInternalTeamSynergy(player, team);
  }
  
  // For external players, calculate team style compatibility
  return calculateExternalPlayerFit(player, team, allPlayers);
}

/**
 * Calculate synergy for players already on the team using TIR components
 */
function calculateInternalTeamSynergy(player: PlayerWithCurrentData, team: TeamWithCurrentData): number {
  // Base synergy from team TIR (reflects existing team chemistry)
  const tirSynergyBase = Math.min(40, team.tir * 2);
  
  // Player's contribution to team synergy (PIV-based)
  const playerContribution = Math.min(30, (player.piv * 15) + 15);
  
  // Team chemistry bonus (higher for teams with balanced TIR)
  const chemistryBonus = team.synergyFactor ? Math.min(20, team.synergyFactor * 20) : 15;
  
  // Side-specific synergy analysis
  const sideBalance = calculateSideSpecificSynergy(player, team);
  
  return Math.min(100, tirSynergyBase + playerContribution + chemistryBonus + sideBalance);
}

/**
 * Calculate team fit for external players using TIR-based style compatibility
 */
function calculateExternalPlayerFit(
  player: PlayerWithCurrentData, 
  team: TeamWithCurrentData, 
  allPlayers: PlayerWithCurrentData[]
): number {
  // Step 1: Team Style Detection using TIR components
  const teamStyle = detectTeamStyle(team);
  
  // Step 2: Player Style Analysis
  const playerStyle = analyzePlayerStyle(player, allPlayers);
  
  // Step 3: Style Compatibility Scoring
  const styleCompatibility = calculateStyleCompatibility(playerStyle, teamStyle);
  
  // Step 4: Role Network Analysis (advanced role synergy)
  const roleNetworkScore = calculateRoleNetworkSynergy(player, team);
  
  // Step 5: Strategic Gap Analysis
  const gapFillScore = calculateStrategicGapFill(player, team);
  
  // Step 6: Anti-synergy penalty detection
  const antiSynergyPenalty = detectAntiSynergyPatterns(player, team);
  
  // Weighted combination using TIR-inspired formula
  const baseScore = (styleCompatibility * 0.3) + (roleNetworkScore * 0.25) + (gapFillScore * 0.25);
  const modifiedScore = baseScore * (1 - antiSynergyPenalty);
  
  return Math.min(100, Math.max(0, modifiedScore + 20)); // 20-100 range
}

/**
 * Detect team's playing style using TIR methodology
 */
function detectTeamStyle(team: TeamWithCurrentData): 'aggression' | 'structured' | 'adaptive' {
  const players = team.players;
  if (players.length === 0) return 'adaptive';
  
  // Analyze team composition for style indicators
  const entryPlayers = players.filter(p => p.tRole === PlayerRole.Spacetaker).length;
  const supportPlayers = players.filter(p => p.tRole === PlayerRole.Support).length;
  const lurkers = players.filter(p => p.tRole === PlayerRole.Lurker).length;
  
  // Aggression-Heavy: Multiple entry players, fewer support players
  if (entryPlayers >= 2 && supportPlayers <= 1) {
    return 'aggression';
  }
  
  // Structured Control: Balanced roles with strong utility focus  
  if (supportPlayers >= 2 && entryPlayers <= 1) {
    return 'structured';
  }
  
  // Adaptive Hybrid: Balanced approach
  return 'adaptive';
}

/**
 * Analyze individual player's style tendencies
 */
function analyzePlayerStyle(player: PlayerWithCurrentData, allPlayers: PlayerWithCurrentData[]): {
  aggression: number;
  structure: number;
  adaptability: number;
} {
  // Base style from role assignment
  let aggression = 0, structure = 0, adaptability = 50;
  
  switch (player.tRole) {
    case PlayerRole.Spacetaker:
      aggression = 80; structure = 20; adaptability = 60;
      break;
    case PlayerRole.Lurker:  
      aggression = 70; structure = 30; adaptability = 80;
      break;
    case PlayerRole.AWP:
      aggression = 60; structure = 40; adaptability = 70;
      break;
    case PlayerRole.Support:
      aggression = 20; structure = 80; adaptability = 60;
      break;
    case PlayerRole.Anchor:
      aggression = 30; structure = 70; adaptability = 50;
      break;
    case PlayerRole.IGL:
      aggression = 40; structure = 60; adaptability = 90;
      break;
    default:
      aggression = 50; structure = 50; adaptability = 60;
  }
  
  // Modify based on PIV performance (high PIV suggests adaptability)
  if (player.piv > 1.2) {
    adaptability += 20;
    aggression += 10;
  } else if (player.piv < 0.8) {
    structure += 10;
    adaptability -= 10;
  }
  
  return { aggression, structure, adaptability };
}

/**
 * Calculate style compatibility score
 */
function calculateStyleCompatibility(
  playerStyle: { aggression: number; structure: number; adaptability: number },
  teamStyle: 'aggression' | 'structured' | 'adaptive'
): number {
  switch (teamStyle) {
    case 'aggression':
      return (playerStyle.aggression * 0.6) + (playerStyle.adaptability * 0.4);
    case 'structured':
      return (playerStyle.structure * 0.6) + (playerStyle.adaptability * 0.4);
    case 'adaptive':
      return (playerStyle.adaptability * 0.5) + 
             (Math.max(playerStyle.aggression, playerStyle.structure) * 0.5);
    default:
      return 50;
  }
}

/**
 * Calculate role network synergy using TIR role balance principles
 */
function calculateRoleNetworkSynergy(player: PlayerWithCurrentData, team: TeamWithCurrentData): number {
  const teamRoles = team.players.map(p => p.tRole);
  
  // Calculate role balance using TIR methodology
  const roleDistribution = {
    [PlayerRole.IGL]: teamRoles.filter(r => r === PlayerRole.IGL).length,
    [PlayerRole.AWP]: teamRoles.filter(r => r === PlayerRole.AWP).length,
    [PlayerRole.Spacetaker]: teamRoles.filter(r => r === PlayerRole.Spacetaker).length,
    [PlayerRole.Support]: teamRoles.filter(r => r === PlayerRole.Support).length,
    [PlayerRole.Lurker]: teamRoles.filter(r => r === PlayerRole.Lurker).length,
    [PlayerRole.Anchor]: teamRoles.filter(r => r === PlayerRole.Anchor).length,
    [PlayerRole.Rotator]: teamRoles.filter(r => r === PlayerRole.Rotator).length,
  };
  
  // Optimal distribution: 1 IGL, 1 AWP, 1-2 Spacetaker, 1-2 Support, 0-1 Lurker, 1 Anchor
  const currentCount = roleDistribution[player.tRole] || 0;
  
  let synergyScore = 50; // Base score
  
  switch (player.tRole) {
    case PlayerRole.IGL:
      synergyScore = currentCount === 0 ? 90 : 20; // Exactly one IGL needed
      break;
    case PlayerRole.AWP:
      synergyScore = currentCount === 0 ? 85 : 25; // Exactly one AWP needed
      break;
    case PlayerRole.Spacetaker:
      synergyScore = currentCount < 2 ? 75 : 30; // 1-2 entry players
      break;
    case PlayerRole.Support:
      synergyScore = currentCount < 2 ? 70 : 35; // 1-2 support players
      break;
    case PlayerRole.Anchor:
      synergyScore = currentCount === 0 ? 80 : 40; // Usually one anchor
      break;
    case PlayerRole.Lurker:
      synergyScore = currentCount === 0 ? 60 : 35; // Optional role
      break;
    case PlayerRole.Rotator:
      synergyScore = currentCount < 1 ? 65 : 45; // Flexible role
      break;
  }
  
  return synergyScore;
}

/**
 * Calculate strategic gap filling potential
 */
function calculateStrategicGapFill(player: PlayerWithCurrentData, team: TeamWithCurrentData): number {
  if (team.players.length === 0) return 60;
  
  // Analyze team's current PIV distribution
  const teamAvgPIV = team.averagePIV || team.players.reduce((sum, p) => sum + p.piv, 0) / team.players.length;
  const playerPIV = player.piv;
  
  // PIV gap analysis
  let pivGapScore = 50;
  if (playerPIV > teamAvgPIV * 1.2) {
    pivGapScore = 80; // Player significantly above team average
  } else if (playerPIV < teamAvgPIV * 0.8) {
    pivGapScore = 30; // Player below team average
  }
  
  // Side-specific gap analysis using tSidePIV and ctSidePIV if available
  let sideGapBonus = 0;
  if (player.tPIV && player.ctPIV) {
    const teamTSideAvg = team.players.reduce((sum, p) => sum + (p.tPIV || p.piv), 0) / team.players.length;
    const teamCTSideAvg = team.players.reduce((sum, p) => sum + (p.ctPIV || p.piv), 0) / team.players.length;
    
    // Bonus for filling T-side or CT-side gaps
    if (player.tPIV > teamTSideAvg * 1.15) sideGapBonus += 10;
    if (player.ctPIV > teamCTSideAvg * 1.15) sideGapBonus += 10;
  }
  
  return Math.min(100, pivGapScore + sideGapBonus);
}

/**
 * Detect anti-synergy patterns that could hurt team chemistry
 */
function detectAntiSynergyPatterns(player: PlayerWithCurrentData, team: TeamWithCurrentData): number {
  let penalty = 0;
  
  // Role redundancy penalty (TIR anti-synergy principle)
  const roleCount = team.players.filter(p => p.tRole === player.tRole).length;
  if (roleCount >= 2 && (player.tRole === PlayerRole.IGL || player.tRole === PlayerRole.AWP)) {
    penalty += 0.4; // Heavy penalty for duplicate core roles
  } else if (roleCount >= 3) {
    penalty += 0.3; // Penalty for excessive role duplication
  }
  
  // Performance clash detection (multiple star players can clash)
  const highPerformers = team.players.filter(p => p.piv > 1.3).length;
  if (player.piv > 1.3 && highPerformers >= 2) {
    penalty += 0.1; // Minor penalty for potential ego clashes
  }
  
  // Style mismatch penalty
  const teamStyle = detectTeamStyle(team);
  const playerStyleMismatch = calculateStyleMismatchPenalty(player, teamStyle);
  penalty += playerStyleMismatch;
  
  return Math.min(0.5, penalty); // Cap penalty at 50%
}

/**
 * Calculate style mismatch penalty
 */
function calculateStyleMismatchPenalty(player: PlayerWithCurrentData, teamStyle: 'aggression' | 'structured' | 'adaptive'): number {
  // Extreme mismatches get penalized
  if (teamStyle === 'aggression' && player.tRole === PlayerRole.Support) {
    return 0.15; // Support player in aggro team
  }
  if (teamStyle === 'structured' && player.tRole === PlayerRole.Lurker) {
    return 0.10; // Lurker in structured team
  }
  
  return 0; // No penalty for most combinations
}

/**
 * Calculate side-specific synergy balance
 */
function calculateSideSpecificSynergy(player: PlayerWithCurrentData, team: TeamWithCurrentData): number {
  if (!player.tPIV || !player.ctPIV) return 5; // Default bonus
  
  // Analyze player's side balance
  const sideBalance = Math.abs(player.tPIV - player.ctPIV);
  
  // Well-rounded players get bonus (small side difference)
  if (sideBalance < 0.2) {
    return 15; // Versatile player bonus
  } else if (sideBalance > 0.5) {
    return 5; // Side-specific specialist (neutral)
  }
  
  return 10; // Moderate balance
}

/**
 * Calculate advanced TIR-based FIT score for dynamic team compatibility
 */
function calculateTIRBasedFit(player: PlayerWithCurrentData, team: TeamWithCurrentData): number {
  // Step 1: Detect team style from TIR data
  const teamStyle = detectTeamStyle(team);
  
  // Step 2: Analyze player style compatibility
  const playerStyleScore = analyzePlayerStyleCompatibility(player, teamStyle);
  
  // Step 3: Calculate role network synergy using TIR methodology
  const roleNetworkScore = calculateRoleNetworkSynergy(player, team);
  
  // Step 4: Strategic gap analysis using PIV distribution
  const gapFillingScore = calculateStrategicGapFill(player, team);
  
  // Step 5: Anti-synergy detection (role redundancy penalties)
  const antiSynergyPenalty = detectAntiSynergyPatterns(player, team);
  
  // Step 6: Side-specific performance integration
  const sideSpecificBonus = calculateSideSpecificSynergy(player, team);
  
  // Combine all factors with TIR-based weightings
  const rawScore = (
    (playerStyleScore * 0.30) +
    (roleNetworkScore * 0.25) +
    (gapFillingScore * 0.20) +
    (sideSpecificBonus * 0.15) +
    (player.piv * 35 * 0.10) // PIV baseline
  );
  
  // Apply anti-synergy penalty
  const penalizedScore = rawScore * (1 - antiSynergyPenalty);
  
  // Ensure score is in 20-100 range for meaningful differentiation
  return Math.min(100, Math.max(20, Math.round(penalizedScore)));
}

/**
 * Analyze player style compatibility with team strategic approach
 */
function analyzePlayerStyleCompatibility(player: PlayerWithCurrentData, teamStyle: string): number {
  const baseScore = 70;
  
  // Calculate aggression indicator from role and PIV distribution
  const isAggressiveRole = [PlayerRole.Spacetaker, PlayerRole.Lurker].includes(player.tRole);
  const hasAggressivePIV = (player.tPIV || 0) > (player.ctPIV || 0);
  
  // Calculate structured indicator
  const isStructuredRole = [PlayerRole.IGL, PlayerRole.Support, PlayerRole.Anchor].includes(player.tRole);
  const hasBalancedPIV = Math.abs((player.tPIV || 0) - (player.ctPIV || 0)) < 0.15;
  
  // Style compatibility scoring
  switch (teamStyle) {
    case 'aggression':
      if (isAggressiveRole || hasAggressivePIV) return baseScore + 25;
      if (isStructuredRole && !hasAggressivePIV) return baseScore - 10;
      break;
    case 'structured':
      if (isStructuredRole || hasBalancedPIV) return baseScore + 25;
      if (isAggressiveRole && !hasBalancedPIV) return baseScore - 10;
      break;
    case 'adaptive':
      if (hasBalancedPIV) return baseScore + 20;
      break;
  }
  
  return baseScore;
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
  // Use authentic PIV score as primary performance metric (scale 5-7 PIV to 0-100)
  const pivScore = Math.min(100, Math.max(0, (player.piv / 7.0) * 100));
  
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