import type { PlayerWithPIV, TeamWithTIR } from '@/lib/calculations/types';

export interface RoleScarcityData {
  role: string;
  count: number;
  avgPIV: number;
  avgPrice: number;
  topPIV: number;
  scarcityScore: number;
  tier: 'abundant' | 'balanced' | 'scarce' | 'rare';
}

export interface ROIData {
  playerId: string;
  playerName: string;
  team: string;
  piv: number;
  price: number;
  valueContribution: number;
  efficiencyRating: number;
  pricePerPIV: number;
  roiScore: number;
  teamTIR: number;
  teamAvgPIV: number;
  pivShare: number;
}

export function calculateRoleScarcity(players: PlayerWithPIV[]): RoleScarcityData[] {
  if (players.length === 0) return [];

  const datasetAvgPIV = players.reduce((sum, p) => sum + (p.authenticPIV || 0), 0) / players.length;
  const totalPlayers = players.length;

  const roleGroups = new Map<string, PlayerWithPIV[]>();
  
  players.forEach(player => {
    const role = player.tRole || 'Unknown';
    if (!roleGroups.has(role)) {
      roleGroups.set(role, []);
    }
    roleGroups.get(role)!.push(player);
  });

  const avgRoleSize = totalPlayers / roleGroups.size;

  return Array.from(roleGroups.entries()).map(([role, rolePlayers]) => {
    const playersWithPrice = rolePlayers.filter(p => p.price && p.price > 0);
    
    const count = rolePlayers.length;
    const pivValues = rolePlayers.map(p => p.authenticPIV || 0);
    const avgPIV = pivValues.reduce((sum, p) => sum + p, 0) / count;
    const avgPrice = playersWithPrice.length > 0
      ? playersWithPrice.reduce((sum, p) => sum + (p.price || 0), 0) / playersWithPrice.length
      : 0;
    const topPIV = Math.max(...pivValues);

    const talentGap = avgPIV > 0 ? (topPIV - avgPIV) / avgPIV : 0;
    const talentConcentration = Math.min(50, talentGap * 50);
    
    const supplyScarcity = count > 0 ? Math.min(30, (avgRoleSize / count) * 15) : 0;
    
    const qualityPremium = datasetAvgPIV > 0 ? Math.min(20, ((avgPIV - datasetAvgPIV) / datasetAvgPIV) * 20) : 0;
    
    const scarcityScore = talentConcentration + supplyScarcity + qualityPremium;

    let tier: 'abundant' | 'balanced' | 'scarce' | 'rare';
    if (scarcityScore >= 60) tier = 'rare';
    else if (scarcityScore >= 40) tier = 'scarce';
    else if (scarcityScore >= 20) tier = 'balanced';
    else tier = 'abundant';

    return {
      role,
      count,
      avgPIV,
      avgPrice,
      topPIV,
      scarcityScore,
      tier
    };
  });
}

export function calculateRosterROI(
  players: PlayerWithPIV[], 
  teams: TeamWithTIR[],
  teamName?: string
): ROIData[] {
  const filteredPlayers = teamName 
    ? players.filter(p => p.team === teamName)
    : players;

  return filteredPlayers.map(player => {
    const team = teams.find(t => t.name === player.team);
    const teamPlayers = players.filter(p => p.team === player.team);
    const playerPrice = player.price || 0;

    const teamAvgPIV = teamPlayers.length > 0
      ? teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0) / teamPlayers.length
      : 1;

    const teamTotalPIV = teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0);

    const pivShare = teamTotalPIV > 0 ? (player.piv || 0) / teamTotalPIV : 0;
    const valueContribution = team ? pivShare * (team.tir || 0) : 0;

    const efficiencyRating = teamAvgPIV > 0 ? ((player.piv || 0) / teamAvgPIV) * 100 : 100;

    const pricePerPIV = (player.piv || 0) > 0 && playerPrice > 0
      ? playerPrice / (player.piv || 0)
      : playerPrice > 0 ? Infinity : 0;

    const roiScore = playerPrice > 0 && (player.piv || 0) > 0
      ? ((player.piv || 0) / playerPrice) * 1000000
      : playerPrice === 0 ? Infinity : 0;

    return {
      playerId: player.id,
      playerName: player.name,
      team: player.team,
      piv: player.piv || 0,
      price: playerPrice,
      valueContribution,
      efficiencyRating,
      pricePerPIV,
      roiScore,
      teamTIR: team?.tir || 0,
      teamAvgPIV,
      pivShare
    };
  });
}

export interface PlayerConsistency {
  playerId: string;
  playerName: string;
  team: string;
  piv: number;
  teamAvgPIV: number;
  pivDeviation: number;
  consistencyScore: number;
  riskCategory: 'low' | 'medium' | 'high';
  quadrant: string;
}

export interface TeamConsistency {
  team: string;
  tir: number;
  avgPIV: number;
  stdDev: number;
  variance: number;
  consistencyScore: number;
  playerCount: number;
}

export interface ConsistencyData {
  players: PlayerConsistency[];
  teams: TeamConsistency[];
}

export function calculateConsistency(
  players: PlayerWithPIV[],
  teams: TeamWithTIR[],
  teamName?: string
): ConsistencyData {
  const filteredPlayers = teamName
    ? players.filter(p => p.team === teamName)
    : players;

  const teamConsistency: TeamConsistency[] = [];
  const playerConsistency: PlayerConsistency[] = [];

  const teamGroups = new Map<string, PlayerWithPIV[]>();
  filteredPlayers.forEach(player => {
    if (!teamGroups.has(player.team)) {
      teamGroups.set(player.team, []);
    }
    teamGroups.get(player.team)!.push(player);
  });

  teamGroups.forEach((teamPlayers, teamName) => {
    const team = teams.find(t => t.name === teamName);
    const pivValues = teamPlayers.map(p => p.piv || 0);
    const avgPIV = pivValues.reduce((sum, v) => sum + v, 0) / pivValues.length;

    const variance = pivValues.length > 1
      ? pivValues.reduce((sum, v) => sum + Math.pow(v - avgPIV, 2), 0) / (pivValues.length - 1)
      : 0;
    const stdDev = Math.sqrt(variance);

    const consistencyScore = avgPIV > 0 ? Math.max(0, 100 - (stdDev / avgPIV) * 100) : 0;

    teamConsistency.push({
      team: teamName,
      tir: team?.tir || 0,
      avgPIV,
      stdDev,
      variance,
      consistencyScore,
      playerCount: teamPlayers.length
    });

    teamPlayers.forEach(player => {
      const pivDeviation = Math.abs((player.piv || 0) - avgPIV);
      const playerConsScore = avgPIV > 0 ? Math.max(0, 100 - (pivDeviation / avgPIV) * 100) : 0;

      let riskCategory: 'low' | 'medium' | 'high';
      if (playerConsScore >= 80) riskCategory = 'low';
      else if (playerConsScore >= 60) riskCategory = 'medium';
      else riskCategory = 'high';

      const isAboveAvg = (player.piv || 0) >= avgPIV;
      const isConsistent = playerConsScore >= 80;
      
      let quadrant: string;
      if (isAboveAvg && isConsistent) quadrant = 'Star';
      else if (isAboveAvg && !isConsistent) quadrant = 'Volatile';
      else if (!isAboveAvg && isConsistent) quadrant = 'Reliable';
      else quadrant = 'Risky';

      playerConsistency.push({
        playerId: player.id,
        playerName: player.name,
        team: player.team,
        piv: player.piv || 0,
        teamAvgPIV: avgPIV,
        pivDeviation,
        consistencyScore: playerConsScore,
        riskCategory,
        quadrant
      });
    });
  });

  return {
    players: playerConsistency,
    teams: teamConsistency
  };
}
