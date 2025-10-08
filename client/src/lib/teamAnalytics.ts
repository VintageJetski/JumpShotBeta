import { PlayerWithPIV } from '@shared/schema';

// ANTI-SYNTHETIC: rawStats is REQUIRED - no defaults allowed
type PlayerWithAuthenticStats = PlayerWithPIV & {
  rawStats: NonNullable<PlayerWithPIV['rawStats']>;
};

export interface TeamAnalytic {
  name: string;
  value: number;
  benchmark: number;
  isStrength: boolean;
  rank: number;
  zScore?: number;
  percentile?: number;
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

  // Aggregate using AUTHENTIC fields from Supabase (snake_case)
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
  let totalTRoundsWon = 0;
  let totalCTRoundsWon = 0;
  let totalRounds = 0;

  validPlayers.forEach(player => {
    const stats = player.rawStats;
    
    // CORRECT FIELD NAMES from PlayerRawStats (camelCase)
    // First kills from kill_stats table
    totalFirstKills += (stats.tFirstKills || 0) + (stats.ctFirstKills || 0);
    totalFirstDeaths += (stats.tFirstDeaths || 0) + (stats.ctFirstDeaths || 0);
    
    // Flash assists from utility stats
    totalFlashAssists += stats.assistedFlashes || 0;
    totalFlashesThrown += stats.flashesThrown || 0;
    
    // AWP and total kills
    totalAwpKills += stats.awpKills || 0; // May be legitimately 0
    totalKills += stats.kills || 0;
    
    // Trade data from general_stats
    totalTradeKills += stats.tradeKills || 0;
    totalTradeDeaths += stats.tradeDeaths || 0;
    
    // Utility damage
    totalUtilityDamage += stats.totalUtilDmg || 0;
    // Calculate total utility thrown from individual grenade counts
    totalUtilityThrown += (stats.flashesThrown || 0) + 
                         (stats.heThrown || 0) + 
                         (stats.infernosThrown || 0) + 
                         (stats.smokesThrown || 0);
    
    // Round context for side specialization
    totalTRoundsWon += stats.tRoundsWon || 0;
    totalCTRoundsWon += stats.ctRoundsWon || 0;
    totalRounds += stats.totalRoundsWon || 0;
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

  // Side specialization metrics
  const tSideWinRate = totalRounds > 0 
    ? (totalTRoundsWon / totalRounds) * 100 
    : 0;
    
  const ctSideWinRate = totalRounds > 0 
    ? (totalCTRoundsWon / totalRounds) * 100 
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
    },
    {
      name: 'T-Side Win Rate',
      value: tSideWinRate,
      benchmark: 48,
      isStrength: tSideWinRate >= 48,
      rank: 0
    },
    {
      name: 'CT-Side Win Rate',
      value: ctSideWinRate,
      benchmark: 52,
      isStrength: ctSideWinRate >= 52,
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
