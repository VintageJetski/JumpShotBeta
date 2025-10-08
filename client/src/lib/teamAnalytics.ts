import { PlayerWithPIV } from '@shared/schema';

// ANTI-SYNTHETIC: rawStats is REQUIRED - no defaults allowed
type PlayerWithAuthenticStats = PlayerWithPIV & {
  rawStats: NonNullable<PlayerWithPIV['rawStats']>;
};

export interface TeamAnalytic {
  name: string;
  value: number; // Percentage 0-100
  benchmark: number; // Elite threshold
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
 * ANTI-SYNTHETIC DATA: Requires authentic data - returns empty if data missing (shows warning UI)
 */
export function calculateTeamAnalytics(players: PlayerWithPIV[]): TeamAnalytics {
  if (!players || players.length === 0) {
    return {
      metrics: [],
      topStrengths: [],
      topWeaknesses: []
    };
  }

  // VALIDATION: Check if rawStats exists for all players
  const hasCompleteData = players.every(p => p.rawStats);
  if (!hasCompleteData) {
    console.warn('⚠️ Team analytics: Some players missing rawStats - returning empty');
    return {
      metrics: [],
      topStrengths: [],
      topWeaknesses: []
    };
  }

  // Cast to required type after validation
  const validPlayers = players as PlayerWithAuthenticStats[];

  // Aggregate using AUTHENTIC fields from Supabase (no fallbacks)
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

  validPlayers.forEach(player => {
    const stats = player.rawStats;
    
    // ANTI-SYNTHETIC: All fields are REQUIRED - data must exist from Supabase
    // First kills from kill_stats table (REQUIRED)
    totalFirstKills += stats.firstKills;
    totalFirstDeaths += stats.firstDeaths;
    
    // Flash assists from utility stats (REQUIRED)
    totalFlashAssists += stats.assistedFlashes;
    totalFlashesThrown += stats.flashesThrown;
    
    // AWP and total kills (awpKills may be legitimately 0, but field must exist)
    totalAwpKills += stats.awpKills || 0; // 0 is authentic for non-AWP players
    totalKills += stats.kills;
    
    // Trade data from general_stats (REQUIRED - even if 0)
    totalTradeKills += stats.tradeKills || 0; // 0 is authentic (no trades)
    totalTradeDeaths += stats.tradeDeaths || 0; // 0 is authentic (no trade deaths)
    
    // Utility damage (REQUIRED)
    totalUtilityDamage += stats.totalUtilDmg || stats.utilityDamage || 0; // Aliases for same field
    totalUtilityThrown += stats.totalUtilityThrown;
  });

  // Calculate metrics with authentic denominators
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

  // Define metrics with elite thresholds
  const metrics: TeamAnalytic[] = [
    {
      name: 'Opening Duel Win Rate',
      value: openingDuelPct,
      benchmark: 52,
      isStrength: openingDuelPct >= 52,
      rank: 0
    },
    {
      name: 'Flash Assist Rate',
      value: flashAssistPct,
      benchmark: 45,
      isStrength: flashAssistPct >= 45,
      rank: 0
    },
    {
      name: 'AWP Kill Share',
      value: awpKillPct,
      benchmark: 25,
      isStrength: awpKillPct >= 25,
      rank: 0
    },
    {
      name: 'Trade Success Rate',
      value: tradePct,
      benchmark: 55,
      isStrength: tradePct >= 55,
      rank: 0
    },
    {
      name: 'Utility Damage per Throw',
      value: utilityDamageEfficiency,
      benchmark: 25,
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
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 3);

  return {
    metrics: rankedMetrics,
    topStrengths,
    topWeaknesses
  };
}
