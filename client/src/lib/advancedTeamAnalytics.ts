import { PlayerWithPIV } from '@shared/schema';

export interface ClutchStats {
  totalClutches: number;
  clutchesWon: number;
  clutchConversionRate: number;
  clutchByScenario: {
    '1v1': { attempts: number; wins: number; rate: number };
    '1v2': { attempts: number; wins: number; rate: number };
    '1v3': { attempts: number; wins: number; rate: number };
    '1v4+': { attempts: number; wins: number; rate: number };
  };
  clutchBySide: {
    ct: { attempts: number; wins: number; rate: number };
    t: { attempts: number; wins: number; rate: number };
  };
}

export interface TeamMetric {
  id: string;
  name: string;
  value: number;
  benchmark: number;
  zScore: number;
  percentile: number;
  isOutlier: boolean;
  category: 'combat' | 'clutch' | 'utility' | 'side_balance' | 'role_distribution' | 'economic';
}

export interface InsightRecommendation {
  type: 'strength' | 'weakness' | 'optimization';
  metric: string;
  message: string;
  priority: 'high' | 'medium' | 'low';
}

export interface AdvancedTeamAnalytics {
  metrics: TeamMetric[];
  outliers: {
    strengths: TeamMetric[];
    weaknesses: TeamMetric[];
  };
  insights: InsightRecommendation[];
  clutchPerformance?: ClutchStats;
}

/**
 * Statistical Outlier Detection Engine
 * Uses z-score analysis to identify team strengths and weaknesses
 */
export class TeamAnalyticsEngine {
  private static readonly Z_SCORE_THRESHOLD = 1.5; // ~15% outliers

  /**
   * Calculate z-score for a value
   */
  private static calculateZScore(value: number, mean: number, stdDev: number): number {
    if (stdDev === 0) return 0;
    return (value - mean) / stdDev;
  }

  /**
   * Calculate percentile rank
   */
  private static calculatePercentile(zScore: number): number {
    // Approximate percentile from z-score using normal distribution
    const t = 1 / (1 + 0.2316419 * Math.abs(zScore));
    const d = 0.3989423 * Math.exp(-zScore * zScore / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return zScore >= 0 ? (1 - p) * 100 : p * 100;
  }

  /**
   * Calculate comprehensive team analytics with outlier detection
   */
  static calculateAnalytics(
    teamPlayers: PlayerWithPIV[],
    allTeamsPlayers: PlayerWithPIV[],
    clutchStats?: ClutchStats
  ): AdvancedTeamAnalytics {
    if (!teamPlayers || teamPlayers.length === 0) {
      return {
        metrics: [],
        outliers: { strengths: [], weaknesses: [] },
        insights: []
      };
    }

    // Calculate team metrics
    const teamMetrics = this.calculateTeamMetrics(teamPlayers);
    
    // Calculate database-wide statistics for comparison
    const dbStats = this.calculateDatabaseStats(allTeamsPlayers);
    
    // Calculate z-scores and identify outliers with NaN safeguards
    const metricsWithScores = teamMetrics.map(metric => {
      const dbMetric = dbStats[metric.id];
      
      // Missing stats or insufficient data - return neutral values
      if (!dbMetric || isNaN(dbMetric.mean) || isNaN(dbMetric.stdDev)) {
        return {
          ...metric,
          zScore: 0,
          percentile: 50,
          isOutlier: false
        };
      }
      
      const zScore = this.calculateZScore(metric.value, dbMetric.mean, dbMetric.stdDev);
      
      // Guard against NaN z-scores
      if (isNaN(zScore) || !isFinite(zScore)) {
        return {
          ...metric,
          zScore: 0,
          percentile: 50,
          isOutlier: false
        };
      }
      
      const percentile = this.calculatePercentile(zScore);
      
      return {
        ...metric,
        zScore,
        percentile,
        isOutlier: Math.abs(zScore) > this.Z_SCORE_THRESHOLD
      };
    });

    // Separate outliers
    const outliers = {
      strengths: metricsWithScores
        .filter(m => m.zScore > this.Z_SCORE_THRESHOLD)
        .sort((a, b) => b.zScore - a.zScore)
        .slice(0, 5),
      weaknesses: metricsWithScores
        .filter(m => m.zScore < -this.Z_SCORE_THRESHOLD)
        .sort((a, b) => a.zScore - b.zScore)
        .slice(0, 5)
    };

    // Generate insights and filter out null/empty messages
    const insights = this.generateInsights(metricsWithScores, clutchStats)
      .filter(insight => insight.message && insight.message.trim().length > 0);

    return {
      metrics: metricsWithScores,
      outliers,
      insights,
      clutchPerformance: clutchStats
    };
  }

  /**
   * Calculate all team metrics from player stats
   */
  private static calculateTeamMetrics(players: PlayerWithPIV[]): TeamMetric[] {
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
    let totalADR_T = 0;
    let totalADR_CT = 0;
    let totalKAST_T = 0;
    let totalKAST_CT = 0;

    players.forEach(player => {
      const stats = player.rawStats;
      if (!stats) return;
      
      // Combat metrics
      totalFirstKills += (stats.tFirstKills || 0) + (stats.ctFirstKills || 0);
      totalFirstDeaths += (stats.tFirstDeaths || 0) + (stats.ctFirstDeaths || 0);
      totalFlashAssists += stats.assistedFlashes || 0;
      totalFlashesThrown += stats.flashesThrown || 0;
      totalAwpKills += stats.awpKills || 0;
      totalKills += stats.kills || 0;
      
      // DEBUG: Log AWP kills data
      if ((stats.awpKills || 0) > 0) {
        console.log(`🔫 AWP KILLS DEBUG: ${player.name} has ${stats.awpKills} AWP kills out of ${stats.kills} total kills`);
      }
      totalTradeKills += stats.tradeKills || 0;
      totalTradeDeaths += stats.tradeDeaths || 0;
      
      // Utility metrics
      totalUtilityDamage += stats.totalUtilDmg || 0;
      totalUtilityThrown += (stats.flashesThrown || 0) + (stats.heThrown || 0) + 
                           (stats.infernosThrown || 0) + (stats.smokesThrown || 0);
      
      // Side-specific performance (already averaged per player)
      totalADR_T += stats.adrTSide || 0;
      totalADR_CT += stats.adrCtSide || 0;
      totalKAST_T += stats.kastTSide || 0;
      totalKAST_CT += stats.kastCtSide || 0;
    });

    const playerCount = players.length;
    
    // Calculate metrics
    const metrics: TeamMetric[] = [
      // Combat Metrics
      {
        id: 'opening_duel_rate',
        name: 'Opening Duel Win Rate',
        value: totalFirstKills + totalFirstDeaths > 0 
          ? (totalFirstKills / (totalFirstKills + totalFirstDeaths)) * 100 
          : 0,
        benchmark: 50,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'combat'
      },
      {
        id: 'trade_efficiency',
        name: 'Trade Efficiency',
        value: totalTradeKills + totalTradeDeaths > 0 
          ? (totalTradeKills / (totalTradeKills + totalTradeDeaths)) * 100 
          : 0,
        benchmark: 50,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'combat'
      },
      
      // Utility Metrics
      {
        id: 'flash_assist_rate',
        name: 'Flash Assist Rate',
        value: totalFlashesThrown > 0 
          ? (totalFlashAssists / totalFlashesThrown) * 100 
          : 0,
        benchmark: 40,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'utility'
      },
      {
        id: 'utility_damage_efficiency',
        name: 'Utility Damage per Throw',
        value: totalUtilityThrown > 0 ? totalUtilityDamage / totalUtilityThrown : 0,
        benchmark: 22,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'utility'
      },
      
      // Role Distribution
      {
        id: 'awp_kill_share',
        name: 'AWP Kill Share',
        value: totalKills > 0 ? (totalAwpKills / totalKills) * 100 : 0,
        benchmark: 25,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'role_distribution'
      },
      
      // Side Balance (using averages, not percentages)
      {
        id: 't_side_adr',
        name: 'T-Side Average Damage',
        value: playerCount > 0 ? totalADR_T / playerCount : 0,
        benchmark: 75,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'side_balance'
      },
      {
        id: 'ct_side_adr',
        name: 'CT-Side Average Damage',
        value: playerCount > 0 ? totalADR_CT / playerCount : 0,
        benchmark: 75,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'side_balance'
      },
      {
        id: 't_side_kast',
        name: 'T-Side KAST',
        value: playerCount > 0 ? (totalKAST_T / playerCount) * 100 : 0,
        benchmark: 70,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'side_balance'
      },
      {
        id: 'ct_side_kast',
        name: 'CT-Side KAST',
        value: playerCount > 0 ? (totalKAST_CT / playerCount) * 100 : 0,
        benchmark: 70,
        zScore: 0,
        percentile: 50,
        isOutlier: false,
        category: 'side_balance'
      }
    ];

    return metrics;
  }

  /**
   * Calculate database-wide statistics for each metric
   * Includes safeguards for small sample sizes and zero variance
   */
  private static calculateDatabaseStats(allPlayers: PlayerWithPIV[]): Record<string, { mean: number; stdDev: number }> {
    // Group players by team to calculate team-level stats
    const teamMap = new Map<string, PlayerWithPIV[]>();
    allPlayers.forEach(player => {
      if (!teamMap.has(player.team)) {
        teamMap.set(player.team, []);
      }
      teamMap.get(player.team)!.push(player);
    });

    // Calculate metrics for each team
    const allTeamMetrics = Array.from(teamMap.values()).map(teamPlayers => 
      this.calculateTeamMetrics(teamPlayers)
    );

    // Calculate mean and std dev for each metric
    const stats: Record<string, { mean: number; stdDev: number }> = {};
    
    // Require minimum 3 teams for meaningful statistics
    if (allTeamMetrics.length < 3) {
      return stats;
    }

    const firstTeamMetrics = allTeamMetrics[0];
    firstTeamMetrics.forEach(metric => {
      const values = allTeamMetrics.map(teamMetrics => 
        teamMetrics.find(m => m.id === metric.id)?.value || 0
      );
      
      const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
      const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
      const stdDev = Math.sqrt(variance);
      
      // Only add stats if stdDev is meaningful (> 0.01 to avoid division by near-zero)
      if (stdDev > 0.01) {
        stats[metric.id] = { mean, stdDev };
      } else {
        // Zero variance means all teams have same value - set default stats
        stats[metric.id] = { mean, stdDev: 1 }; // Use stdDev=1 to avoid NaN in z-score
      }
    });

    return stats;
  }

  /**
   * Generate actionable insights from metrics
   */
  private static generateInsights(
    metrics: TeamMetric[],
    clutchStats?: ClutchStats
  ): InsightRecommendation[] {
    const insights: InsightRecommendation[] = [];

    // Opening duel analysis
    const openingDuel = metrics.find(m => m.id === 'opening_duel_rate');
    if (openingDuel && openingDuel.value < 45) {
      insights.push({
        type: 'weakness',
        metric: 'Opening Duels',
        message: `Low opening duel success (${openingDuel.value.toFixed(1)}%) suggests need for aggressive entry fragger`,
        priority: 'high'
      });
    } else if (openingDuel && openingDuel.value > 55) {
      insights.push({
        type: 'strength',
        metric: 'Opening Duels',
        message: `Elite opening duel success (${openingDuel.value.toFixed(1)}%) - ${((openingDuel.value - 50) / 5 * 100).toFixed(0)}% above average`,
        priority: 'high'
      });
    }

    // Trade efficiency analysis
    const trade = metrics.find(m => m.id === 'trade_efficiency');
    if (trade && trade.value > 60) {
      insights.push({
        type: 'strength',
        metric: 'Team Coordination',
        message: `Exceptional trade discipline (${trade.value.toFixed(1)}%) - team fights together effectively`,
        priority: 'high'
      });
    }

    // Utility coordination
    const flashAssist = metrics.find(m => m.id === 'flash_assist_rate');
    const utilDmg = metrics.find(m => m.id === 'utility_damage_efficiency');
    if (utilDmg && flashAssist && utilDmg.value > 25 && flashAssist.value < 35) {
      insights.push({
        type: 'optimization',
        metric: 'Utility Usage',
        message: 'Good grenade damage but poor flash coordination - improve utility synchronization',
        priority: 'medium'
      });
    }

    // Side specialization
    const tWinRate = metrics.find(m => m.id === 't_side_win_rate');
    const ctWinRate = metrics.find(m => m.id === 'ct_side_win_rate');
    if (tWinRate && ctWinRate) {
      const diff = Math.abs(tWinRate.value - ctWinRate.value);
      if (diff > 15) {
        const dominantSide = tWinRate.value > ctWinRate.value ? 'T' : 'CT';
        const weakSide = dominantSide === 'T' ? 'CT' : 'T';
        insights.push({
          type: 'optimization',
          metric: 'Side Balance',
          message: `${dominantSide}-side specialists (${diff.toFixed(1)}% gap) - consider adjusting ${weakSide}-side strategy`,
          priority: 'medium'
        });
      }
    }

    // Clutch performance
    if (clutchStats) {
      if (clutchStats.clutchByScenario['1v1'].rate < 35) {
        insights.push({
          type: 'weakness',
          metric: 'Clutch Performance',
          message: `Poor 1v1 clutch rate (${clutchStats.clutchByScenario['1v1'].rate.toFixed(1)}%) indicates decision-making or aim issues`,
          priority: 'high'
        });
      }
      
      if (clutchStats.clutchByScenario['1v2'].rate > 25) {
        insights.push({
          type: 'strength',
          metric: 'Clutch Ability',
          message: `Elite 1v2 clutch ability (${clutchStats.clutchByScenario['1v2'].rate.toFixed(1)}%) - 2x league average`,
          priority: 'high'
        });
      }
    }

    // AWP utilization
    const awpShare = metrics.find(m => m.id === 'awp_kill_share');
    if (awpShare && awpShare.value < 15) {
      insights.push({
        type: 'weakness',
        metric: 'AWP Impact',
        message: `Low AWP kill share (${awpShare.value.toFixed(1)}%) - consider AWP role optimization`,
        priority: 'medium'
      });
    } else if (awpShare && awpShare.value > 35) {
      insights.push({
        type: 'strength',
        metric: 'AWP Dominance',
        message: `High AWP impact (${awpShare.value.toFixed(1)}%) - effective sniper utilization`,
        priority: 'medium'
      });
    }

    return insights.sort((a, b) => {
      const priorityMap = { high: 3, medium: 2, low: 1 };
      return priorityMap[b.priority] - priorityMap[a.priority];
    });
  }
}
