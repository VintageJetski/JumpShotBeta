import { PlayerWithPIV } from '@shared/schema';

/**
 * Deficiency severity levels based on how far below benchmark
 */
export type DeficiencySeverity = 'critical' | 'high' | 'medium' | 'low';

/**
 * Team deficiency analysis result
 */
export interface TeamDeficiency {
  metric: string;
  name: string;
  currentValue: number;
  benchmark: number;
  deficit: number;
  severity: DeficiencySeverity;
  flag: string;
  priority: number;
}

/**
 * Complete deficiency analysis for a team
 */
export interface DeficiencyAnalysis {
  deficiencies: TeamDeficiency[];
  topThreeDeficiencies: TeamDeficiency[];
  strengths: TeamDeficiency[];
}

/**
 * Calculate deficiency severity based on deficit percentage
 */
function calculateSeverity(deficit: number, benchmark: number): DeficiencySeverity {
  const deficitPercent = (deficit / benchmark) * 100;
  
  if (deficitPercent > 20) return 'critical';
  if (deficitPercent > 10) return 'high';
  if (deficitPercent > 5) return 'medium';
  return 'low';
}

/**
 * Calculate priority score (1-10) based on severity and deficit size
 */
function calculatePriority(severity: DeficiencySeverity, deficit: number): number {
  const basePriority = {
    critical: 10,
    high: 7,
    medium: 5,
    low: 3
  }[severity];
  
  // Boost priority by deficit magnitude
  const deficitBoost = Math.min(2, deficit / 10);
  return Math.min(10, basePriority + deficitBoost);
}

/**
 * Extract raw stats from player data with fallbacks
 * Maps actual Supabase field names (camelCase) to expected values
 */
function extractPlayerStats(player: PlayerWithPIV) {
  const rawStats = player.rawStats || {};
  
  return {
    // Opening duels: use t/ct first kills/deaths (camelCase fields)
    openingKills: (rawStats.tFirstKills || 0) + (rawStats.ctFirstKills || 0),
    openingDeaths: (rawStats.tFirstDeaths || 0) + (rawStats.ctFirstDeaths || 0),
    
    // Flash assists: use assistedFlashes from rawStats (camelCase)
    flashAssists: rawStats.assistedFlashes || 0,
    totalFlashes: rawStats.flashesThrown || (rawStats.tFlashesThrown || 0) + (rawStats.ctFlashesThrown || 0),
    
    // AWP kills and total kills (camelCase)
    awpKills: rawStats.awpKills || 0,
    totalKills: rawStats.kills || 0,
    
    // Trade stats (camelCase)
    tradeKills: rawStats.tradeKills || 0,
    tradeDeaths: rawStats.tradeDeaths || 0,
    
    // Clutch stats: use clutchWins/Attempts if available, otherwise derive from rawStats
    clutchWins: player.clutchWins || rawStats.clutchWins || 0,
    clutchAttempts: player.clutchAttempts || rawStats.clutchAttempts || 0,
    
    // PIV values
    tSidePIV: player.tSidePIV || player.tPIV || 0,
    ctSidePIV: player.ctSidePIV || player.ctPIV || 0
  };
}

/**
 * Calculate team aggregate metrics from player data
 */
function calculateTeamMetrics(players: PlayerWithPIV[]) {
  if (!players || players.length === 0) {
    return {
      openingDuelWinRate: 0,
      flashAssistRate: 0,
      awpKillShare: 0,
      tradeSuccessRate: 0,
      tSideAvgPIV: 0,
      ctSideAvgPIV: 0,
      clutchWinRate: 0
    };
  }

  // Debug: Log first player's rawStats to see what data we have
  if (players.length > 0 && players[0].rawStats) {
    console.log('🔍 DEFICIENCY DEBUG - First player rawStats keys:', Object.keys(players[0].rawStats));
    console.log('🔍 DEFICIENCY DEBUG - Sample rawStats:', {
      tFirstKills: players[0].rawStats.tFirstKills,
      ctFirstKills: players[0].rawStats.ctFirstKills,
      assistedFlashes: players[0].rawStats.assistedFlashes,
      awpKills: players[0].rawStats.awpKills,
      kills: players[0].rawStats.kills
    });
  }

  // Aggregate raw stats
  let totalOpeningKills = 0;
  let totalOpeningDeaths = 0;
  let totalFlashAssists = 0;
  let totalFlashes = 0;
  let totalAWPKills = 0;
  let totalKills = 0;
  let totalTradeKills = 0;
  let totalTradeDeaths = 0;
  let totalClutchWins = 0;
  let totalClutchAttempts = 0;
  let totalTSidePIV = 0;
  let totalCTSidePIV = 0;

  for (const player of players) {
    const stats = extractPlayerStats(player);
    
    totalOpeningKills += stats.openingKills;
    totalOpeningDeaths += stats.openingDeaths;
    totalFlashAssists += stats.flashAssists;
    totalFlashes += stats.totalFlashes;
    totalAWPKills += stats.awpKills;
    totalKills += stats.totalKills;
    totalTradeKills += stats.tradeKills;
    totalTradeDeaths += stats.tradeDeaths;
    totalClutchWins += stats.clutchWins;
    totalClutchAttempts += stats.clutchAttempts;
    totalTSidePIV += stats.tSidePIV;
    totalCTSidePIV += stats.ctSidePIV;
  }

  // DEBUG: Log clutch data (always log to track all teams)
  const teamName = players[0]?.teamName;
  console.log(`🔍 CLUTCH DEBUG for ${teamName}:`, {
    playerCount: players.length,
    players: players.map(p => ({
      name: p.name,
      clutchWins: extractPlayerStats(p).clutchWins,
      clutchAttempts: extractPlayerStats(p).clutchAttempts,
      rawStatsClutchWins: p.rawStats?.clutchWins,
      rawStatsClutchAttempts: p.rawStats?.clutchAttempts,
      playerClutchWins: p.clutchWins,
      playerClutchAttempts: p.clutchAttempts
    })),
    totalClutchWins,
    totalClutchAttempts,
    calculatedRate: totalClutchAttempts > 0 ? (totalClutchWins / totalClutchAttempts) * 100 : 0
  });

  // Calculate rates with safeguards
  const openingDuelWinRate = totalOpeningKills + totalOpeningDeaths > 0
    ? (totalOpeningKills / (totalOpeningKills + totalOpeningDeaths)) * 100
    : 0;

  const flashAssistRate = totalFlashes > 0
    ? (totalFlashAssists / totalFlashes) * 100
    : 0;

  const awpKillShare = totalKills > 0
    ? (totalAWPKills / totalKills) * 100
    : 0;

  const tradeSuccessRate = totalTradeKills + totalTradeDeaths > 0
    ? (totalTradeKills / (totalTradeKills + totalTradeDeaths)) * 100
    : 0;

  const tSideAvgPIV = players.length > 0
    ? totalTSidePIV / players.length
    : 0;

  const ctSideAvgPIV = players.length > 0
    ? totalCTSidePIV / players.length
    : 0;

  const clutchWinRate = totalClutchAttempts > 0
    ? (totalClutchWins / totalClutchAttempts) * 100
    : 0;

  return {
    openingDuelWinRate,
    flashAssistRate,
    awpKillShare,
    tradeSuccessRate,
    tSideAvgPIV,
    ctSideAvgPIV,
    clutchWinRate
  };
}

/**
 * Analyze team deficiencies against benchmarks
 * Returns all deficiencies, top 3, and strengths
 */
export function analyzeTeamDeficiencies(
  currentLineup: PlayerWithPIV[]
): DeficiencyAnalysis {
  const metrics = calculateTeamMetrics(currentLineup);
  const deficiencies: TeamDeficiency[] = [];
  const strengths: TeamDeficiency[] = [];

  // 1. Opening Duel Win Rate (Benchmark: 45%)
  const openingDuelDeficit = 45 - metrics.openingDuelWinRate;
  if (openingDuelDeficit > 0) {
    deficiencies.push({
      metric: 'openingDuelWinRate',
      name: 'Opening Duel Win Rate',
      currentValue: metrics.openingDuelWinRate,
      benchmark: 45,
      deficit: openingDuelDeficit,
      severity: calculateSeverity(openingDuelDeficit, 45),
      flag: 'Needs entry fraggers',
      priority: calculatePriority(calculateSeverity(openingDuelDeficit, 45), openingDuelDeficit)
    });
  } else {
    strengths.push({
      metric: 'openingDuelWinRate',
      name: 'Opening Duel Win Rate',
      currentValue: metrics.openingDuelWinRate,
      benchmark: 45,
      deficit: 0,
      severity: 'low',
      flag: 'Strong entry fragging',
      priority: 0
    });
  }

  // 2. Flash Assist Rate (Benchmark: 5%)
  const flashAssistDeficit = 5 - metrics.flashAssistRate;
  if (flashAssistDeficit > 0) {
    deficiencies.push({
      metric: 'flashAssistRate',
      name: 'Flash Assist Rate',
      currentValue: metrics.flashAssistRate,
      benchmark: 5,
      deficit: flashAssistDeficit,
      severity: calculateSeverity(flashAssistDeficit, 5),
      flag: 'Needs utility support',
      priority: calculatePriority(calculateSeverity(flashAssistDeficit, 5), flashAssistDeficit)
    });
  } else {
    strengths.push({
      metric: 'flashAssistRate',
      name: 'Flash Assist Rate',
      currentValue: metrics.flashAssistRate,
      benchmark: 5,
      deficit: 0,
      severity: 'low',
      flag: 'Strong utility support',
      priority: 0
    });
  }

  // 3. AWP Kill Share (Benchmark: 8%)
  const awpKillDeficit = 8 - metrics.awpKillShare;
  if (awpKillDeficit > 0) {
    deficiencies.push({
      metric: 'awpKillShare',
      name: 'AWP Kill Share',
      currentValue: metrics.awpKillShare,
      benchmark: 8,
      deficit: awpKillDeficit,
      severity: calculateSeverity(awpKillDeficit, 8),
      flag: 'Weak AWP presence',
      priority: calculatePriority(calculateSeverity(awpKillDeficit, 8), awpKillDeficit)
    });
  } else {
    strengths.push({
      metric: 'awpKillShare',
      name: 'AWP Kill Share',
      currentValue: metrics.awpKillShare,
      benchmark: 8,
      deficit: 0,
      severity: 'low',
      flag: 'Strong AWP presence',
      priority: 0
    });
  }

  // 4. Trade Success Rate (Benchmark: 45%)
  const tradeSuccessDeficit = 45 - metrics.tradeSuccessRate;
  if (tradeSuccessDeficit > 0) {
    deficiencies.push({
      metric: 'tradeSuccessRate',
      name: 'Trade Success Rate',
      currentValue: metrics.tradeSuccessRate,
      benchmark: 45,
      deficit: tradeSuccessDeficit,
      severity: calculateSeverity(tradeSuccessDeficit, 45),
      flag: 'Poor trade discipline',
      priority: calculatePriority(calculateSeverity(tradeSuccessDeficit, 45), tradeSuccessDeficit)
    });
  } else {
    strengths.push({
      metric: 'tradeSuccessRate',
      name: 'Trade Success Rate',
      currentValue: metrics.tradeSuccessRate,
      benchmark: 45,
      deficit: 0,
      severity: 'low',
      flag: 'Strong trade discipline',
      priority: 0
    });
  }

  // 5. T-Side Average PIV (Benchmark: 1.3)
  const tSideDeficit = (1.3 - metrics.tSideAvgPIV) * 100; // Convert to percentage for consistency
  if (metrics.tSideAvgPIV < 1.3) {
    deficiencies.push({
      metric: 'tSideAvgPIV',
      name: 'T-Side Average PIV',
      currentValue: metrics.tSideAvgPIV,
      benchmark: 1.3,
      deficit: tSideDeficit,
      severity: calculateSeverity(tSideDeficit, 130),
      flag: 'Weak T-side execution',
      priority: calculatePriority(calculateSeverity(tSideDeficit, 130), tSideDeficit)
    });
  } else {
    strengths.push({
      metric: 'tSideAvgPIV',
      name: 'T-Side Average PIV',
      currentValue: metrics.tSideAvgPIV,
      benchmark: 1.3,
      deficit: 0,
      severity: 'low',
      flag: 'Strong T-side execution',
      priority: 0
    });
  }

  // 6. CT-Side Average PIV (Benchmark: 1.3)
  const ctSideDeficit = (1.3 - metrics.ctSideAvgPIV) * 100;
  if (metrics.ctSideAvgPIV < 1.3) {
    deficiencies.push({
      metric: 'ctSideAvgPIV',
      name: 'CT-Side Average PIV',
      currentValue: metrics.ctSideAvgPIV,
      benchmark: 1.3,
      deficit: ctSideDeficit,
      severity: calculateSeverity(ctSideDeficit, 130),
      flag: 'Weak CT-side holds',
      priority: calculatePriority(calculateSeverity(ctSideDeficit, 130), ctSideDeficit)
    });
  } else {
    strengths.push({
      metric: 'ctSideAvgPIV',
      name: 'CT-Side Average PIV',
      currentValue: metrics.ctSideAvgPIV,
      benchmark: 1.3,
      deficit: 0,
      severity: 'low',
      flag: 'Strong CT-side holds',
      priority: 0
    });
  }

  // 7. Clutch Win Rate (Benchmark: 30%)
  const clutchWinDeficit = 30 - metrics.clutchWinRate;
  if (clutchWinDeficit > 0) {
    deficiencies.push({
      metric: 'clutchWinRate',
      name: 'Clutch Win Rate',
      currentValue: metrics.clutchWinRate,
      benchmark: 30,
      deficit: clutchWinDeficit,
      severity: calculateSeverity(clutchWinDeficit, 30),
      flag: 'Weak clutch potential',
      priority: calculatePriority(calculateSeverity(clutchWinDeficit, 30), clutchWinDeficit)
    });
  } else {
    strengths.push({
      metric: 'clutchWinRate',
      name: 'Clutch Win Rate',
      currentValue: metrics.clutchWinRate,
      benchmark: 30,
      deficit: 0,
      severity: 'low',
      flag: 'Strong clutch potential',
      priority: 0
    });
  }

  // Sort deficiencies by priority (highest first)
  const sortedDeficiencies = deficiencies.sort((a, b) => b.priority - a.priority);
  const topThreeDeficiencies = sortedDeficiencies.slice(0, 3);

  console.log('🎯 Deficiency Analysis Complete:');
  console.log(`   Total Deficiencies: ${deficiencies.length}`);
  console.log(`   Total Strengths: ${strengths.length}`);
  if (topThreeDeficiencies.length > 0) {
    console.log('   Top 3 Deficiencies:', topThreeDeficiencies.map(d => d.flag).join(', '));
  }

  return {
    deficiencies: sortedDeficiencies,
    topThreeDeficiencies,
    strengths
  };
}
