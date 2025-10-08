import { PlayerWithPIV } from '@shared/schema';

// Make rawStats optional for compatibility
type PlayerWithOptionalStats = Omit<PlayerWithPIV, 'rawStats'> & {
  rawStats?: PlayerWithPIV['rawStats'];
};

export interface TeamAnalytic {
  name: string;
  value: number; // Percentage 0-100
  benchmark: number; // Database average or elite threshold
  isStrength: boolean; // true if above benchmark
  rank: number; // 1-8 ranking
}

export interface TeamAnalytics {
  metrics: TeamAnalytic[];
  topStrengths: TeamAnalytic[];
  topWeaknesses: TeamAnalytic[];
}

/**
 * Calculate team-level analytics from aggregated player stats
 */
export function calculateTeamAnalytics(players: PlayerWithOptionalStats[]): TeamAnalytics {
  if (!players || players.length === 0) {
    return {
      metrics: [],
      topStrengths: [],
      topWeaknesses: []
    };
  }

  // Check if any player has rawStats - if not, return empty to trigger warning
  const hasRawStats = players.some(p => p.rawStats && Object.keys(p.rawStats).length > 0);
  if (!hasRawStats) {
    return {
      metrics: [],
      topStrengths: [],
      topWeaknesses: []
    };
  }

  // Aggregate player stats
  let totalFirstKills = 0;
  let totalFirstDeaths = 0;
  let totalFlashAssists = 0;
  let totalFlashesThrown = 0;
  let totalAwpKills = 0;
  let totalKills = 0;
  let totalTradeKills = 0;
  let totalTradeDeaths = 0;
  let totalUtilityDamage = 0;
  let totalUtilityThrown = 0;

  players.forEach(player => {
    if (!player.rawStats) return;
    
    const stats = player.rawStats;
    
    // Opening duels
    totalFirstKills += stats.firstKills || 0;
    totalFirstDeaths += stats.firstDeaths || 0;
    
    // Flash assists
    totalFlashAssists += stats.assistedFlashes || 0;
    totalFlashesThrown += stats.flashesThrown || 0;
    
    // AWP kills
    totalAwpKills += stats.awpKills || 0;
    totalKills += stats.kills || 0;
    
    // Trades
    totalTradeKills += stats.tradeKills || 0;
    totalTradeDeaths += stats.tradeDeaths || 0;
    
    // Utility damage
    totalUtilityDamage += stats.totalUtilDmg || stats.utilityDamage || 0;
    totalUtilityThrown += stats.totalUtilityThrown || 0;
    
    // Note: Round win percentages removed - requires rounds-played data not available in PlayerRawStats
    // Would need to aggregate from rounds table separately
    
    // Clutch stats (if available in metrics)
    if (player.metrics) {
      // Try to extract clutch data from metrics if available
      // This is a placeholder - will be refined based on actual data structure
    }
  });

  // Calculate metrics
  const openingDuelPct = totalFirstKills + totalFirstDeaths > 0 
    ? (totalFirstKills / (totalFirstKills + totalFirstDeaths)) * 100 
    : 0;
    
  const flashAssistPct = totalFlashesThrown > 0 
    ? (totalFlashAssists / totalFlashesThrown) * 100 
    : 0;
    
  const awpKillPct = totalKills > 0 
    ? (totalAwpKills / totalKills) * 100 
    : 0;
    
  const tradePct = totalTradeKills + totalTradeDeaths > 0 
    ? (totalTradeKills / (totalTradeKills + totalTradeDeaths)) * 100 
    : 0;
    
  const utilityDamageEfficiency = totalUtilityThrown > 0 
    ? (totalUtilityDamage / totalUtilityThrown) 
    : 0;

  // Define benchmarks (elite thresholds)
  // Note: Removed T-Side/CT-Side Round Win Rate and Clutch Win Rate - requires data not in PlayerRawStats
  const metrics: TeamAnalytic[] = [
    {
      name: 'Opening Duel Win Rate',
      value: openingDuelPct,
      benchmark: 52, // Elite threshold
      isStrength: openingDuelPct >= 52,
      rank: 0
    },
    {
      name: 'Flash Assist Rate',
      value: flashAssistPct,
      benchmark: 45, // Elite threshold
      isStrength: flashAssistPct >= 45,
      rank: 0
    },
    {
      name: 'AWP Kill Share',
      value: awpKillPct,
      benchmark: 25, // Elite threshold (25% of kills from AWP)
      isStrength: awpKillPct >= 25,
      rank: 0
    },
    {
      name: 'Trade Success Rate',
      value: tradePct,
      benchmark: 55, // Elite threshold
      isStrength: tradePct >= 55,
      rank: 0
    },
    {
      name: 'Utility Damage per Throw',
      value: utilityDamageEfficiency,
      benchmark: 25, // Elite threshold (25 damage per utility thrown)
      isStrength: utilityDamageEfficiency >= 25,
      rank: 0
    }
  ];

  // Calculate performance delta from benchmark for ranking
  const metricsWithDelta = metrics.map(m => ({
    ...m,
    delta: m.value - m.benchmark
  }));

  // Sort by delta (descending) and assign ranks
  const rankedMetrics = metricsWithDelta
    .sort((a, b) => b.delta - a.delta)
    .map((m, index) => ({
      ...m,
      rank: index + 1
    }));

  // Get top 3 strengths and weaknesses
  const topStrengths = rankedMetrics
    .filter(m => m.isStrength)
    .slice(0, 3);

  const topWeaknesses = rankedMetrics
    .filter(m => !m.isStrength)
    .sort((a, b) => a.delta - b.delta) // Sort weaknesses by worst first
    .slice(0, 3);

  return {
    metrics: rankedMetrics,
    topStrengths,
    topWeaknesses
  };
}
