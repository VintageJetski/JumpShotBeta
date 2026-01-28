import type { PlayerWithPIV } from '@shared/schema';
import type { TeamWithTIR } from '@/lib/calculations/types';
import { calculatePlayerValuation } from './playerValuation';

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
  valueRating: number;
  valueTier: 'bargain' | 'good_value' | 'fair' | 'expensive' | 'overpriced';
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

    // Use proper player valuation logic from playerValuation.ts
    const valuation = calculatePlayerValuation(playerPrice, player.piv || 0, players);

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
      valueRating: valuation.valueRating,
      valueTier: valuation.valueTier,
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

export interface PositioningData {
  team: string;
  metrics: {
    tir: number;
    avgPIV: number;
    clutchRate: number;
    sideBalance: number;
    tradePerformance: number;
  };
  raw: {
    tir: number;
    avgPIV: number;
    clutchRate: number;
    avgTSidePIV: number;
    avgCTSidePIV: number;
    sideImbalance: number;
    avgTradeKills: number;
    avgTradeDeaths: number;
  };
}

export function calculateCompetitivePositioning(
  players: PlayerWithPIV[],
  teams: TeamWithTIR[],
  filterTeams?: string[]
): PositioningData[] {
  const teamsToAnalyze = filterTeams && filterTeams.length > 0
    ? teams.filter(t => filterTeams.includes(t.name))
    : teams;

  return teamsToAnalyze.map(team => {
    const teamPlayers = players.filter(p => p.team === team.name);
    
    const avgPIV = teamPlayers.length > 0
      ? teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0) / teamPlayers.length
      : 0;

    const avgTSidePIV = teamPlayers.length > 0
      ? teamPlayers.reduce((sum, p) => sum + (p.tSidePIV || 0), 0) / teamPlayers.length
      : 0;

    const avgCTSidePIV = teamPlayers.length > 0
      ? teamPlayers.reduce((sum, p) => sum + (p.ctSidePIV || 0), 0) / teamPlayers.length
      : 0;

    const sideImbalance = avgTSidePIV + avgCTSidePIV > 0
      ? Math.abs(avgTSidePIV - avgCTSidePIV) / (avgTSidePIV + avgCTSidePIV)
      : 0;
    const sideBalance = Math.max(0, 100 - (sideImbalance * 100));

    // Clutch stats - check both clutchStats object and rawStats
    const playersWithClutch = teamPlayers.filter(p => {
      const pAny = p as any;
      const clutchTotal = pAny.clutchStats?.totalClutches || 
        ((p.rawStats as any)?.clutchesWon || 0) + ((p.rawStats as any)?.clutchesLost || 0);
      return clutchTotal > 0;
    });
    const clutchRate = playersWithClutch.length > 0
      ? (playersWithClutch.reduce((sum, p) => {
          const pAny = p as any;
          const won = pAny.clutchStats?.clutchesWon || (p.rawStats as any)?.clutchesWon || 0;
          const total = pAny.clutchStats?.totalClutches || 
            (((p.rawStats as any)?.clutchesWon || 0) + ((p.rawStats as any)?.clutchesLost || 0));
          return sum + (total > 0 ? won / total : 0);
        }, 0) / playersWithClutch.length) * 100
      : 0;

    // Trade stats are in rawStats
    const avgTradeKills = teamPlayers.length > 0
      ? teamPlayers.reduce((sum, p) => sum + ((p.rawStats as any)?.tradeKills || 0), 0) / teamPlayers.length
      : 0;

    const avgTradeDeaths = teamPlayers.length > 0
      ? teamPlayers.reduce((sum, p) => sum + ((p.rawStats as any)?.tradeDeaths || 0), 0) / teamPlayers.length
      : 0;

    const tradePerformance = avgTradeDeaths > 0
      ? (avgTradeKills / avgTradeDeaths) * 100
      : avgTradeKills > 0 ? 100 : 0;

    return {
      team: team.name,
      metrics: {
        tir: team.tir || 0,
        avgPIV,
        clutchRate,
        sideBalance,
        tradePerformance
      },
      raw: {
        tir: team.tir || 0,
        avgPIV,
        clutchRate,
        avgTSidePIV,
        avgCTSidePIV,
        sideImbalance,
        avgTradeKills,
        avgTradeDeaths
      }
    };
  });
}

export interface MomentumData {
  team: string;
  currentTIR: number;
  currentAvgPIV: number;
  avgTIR: number;
  momentumDirection: 'up' | 'down' | 'stable';
  momentumStrength: number;
  pivVariance: number;
  trend: '+' | '-' | '=';
}

export function calculateMomentum(
  players: PlayerWithPIV[],
  teams: TeamWithTIR[],
  teamName?: string
): MomentumData[] {
  const filteredTeams = teamName
    ? teams.filter(t => t.name === teamName)
    : teams;

  const leagueAvgTIR = teams.length > 0
    ? teams.reduce((sum, t) => sum + (t.tir || 0), 0) / teams.length
    : 0;

  return filteredTeams.map(team => {
    const teamPlayers = players.filter(p => p.team === team.name);
    
    const currentAvgPIV = teamPlayers.length > 0
      ? teamPlayers.reduce((sum, p) => sum + (p.piv || 0), 0) / teamPlayers.length
      : 0;

    const pivValues = teamPlayers.map(p => p.piv || 0);
    const pivVariance = pivValues.length > 1
      ? pivValues.reduce((sum, v) => sum + Math.pow(v - currentAvgPIV, 2), 0) / (pivValues.length - 1)
      : 0;

    const currentTIR = team.tir || 0;
    const tirDiffFromAvg = currentTIR - leagueAvgTIR;
    const momentumStrength = leagueAvgTIR > 0 ? (tirDiffFromAvg / leagueAvgTIR) * 100 : 0;

    let momentumDirection: 'up' | 'down' | 'stable';
    let trend: '+' | '-' | '=';
    
    if (momentumStrength > 5) {
      momentumDirection = 'up';
      trend = '+';
    } else if (momentumStrength < -5) {
      momentumDirection = 'down';
      trend = '-';
    } else {
      momentumDirection = 'stable';
      trend = '=';
    }

    return {
      team: team.name,
      currentTIR,
      currentAvgPIV,
      avgTIR: leagueAvgTIR,
      momentumDirection,
      momentumStrength: Math.abs(momentumStrength),
      pivVariance,
      trend
    };
  }).sort((a, b) => b.momentumStrength - a.momentumStrength);
}
