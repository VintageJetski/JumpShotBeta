import { Card } from '@/components/ui/card';
import { AdvancedTeamAnalytics } from '@/lib/advancedTeamAnalytics';
import { TrendingUp, TrendingDown, Target, Lightbulb, AlertTriangle, CheckCircle } from 'lucide-react';
import { motion } from 'framer-motion';

interface TeamAnalyticsProps {
  analytics: AdvancedTeamAnalytics;
}

export default function TeamAnalytics({ analytics }: TeamAnalyticsProps) {
  const { metrics, outliers, insights, clutchPerformance } = analytics;

  if (!metrics || metrics.length === 0) {
    return (
      <div className="space-y-6" data-testid="team-analytics">
        <div className="flex items-center gap-2">
          <Target className="h-5 w-5 text-blue-400" />
          <h3 className="text-lg font-semibold text-white">Team Performance Analysis</h3>
        </div>
        <Card className="bg-yellow-500/10 border-yellow-500/20 p-4">
          <p className="text-yellow-400 text-sm">
            Team analytics unavailable - raw statistics data not loaded from Supabase.
            Populate the player_stats table to enable detailed team analysis.
          </p>
        </Card>
      </div>
    );
  }

  const formatValue = (name: string, value: number) => {
    if (name.includes('Damage')) {
      return value.toFixed(1);
    }
    return `${value.toFixed(1)}%`;
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-400 border-red-500/30 bg-red-500/10';
      case 'medium': return 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10';
      case 'low': return 'text-blue-400 border-blue-500/30 bg-blue-500/10';
      default: return 'text-gray-400';
    }
  };

  const getInsightIcon = (type: string) => {
    switch (type) {
      case 'strength': return <CheckCircle className="h-4 w-4 text-green-400" />;
      case 'weakness': return <AlertTriangle className="h-4 w-4 text-red-400" />;
      case 'optimization': return <Lightbulb className="h-4 w-4 text-yellow-400" />;
      default: return null;
    }
  };

  return (
    <div className="space-y-6" data-testid="team-analytics">
      {/* Header */}
      <div className="flex items-center gap-2">
        <h3 className="text-lg font-semibold text-white">Team Performance Analysis</h3>
      </div>

      {/* Insights - Actionable Recommendations */}
      {insights && insights.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-gray-400 flex items-center gap-2">
            <Lightbulb className="h-4 w-4" />
            Actionable Insights
          </h4>
          <div className="space-y-2">
            {insights.slice(0, 5).map((insight, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <Card className={`p-3 ${getPriorityColor(insight.priority)}`}>
                  <div className="flex items-start gap-2">
                    {getInsightIcon(insight.type)}
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-sm">{insight.metric}</span>
                        <span className="text-xs uppercase opacity-60">{insight.priority}</span>
                      </div>
                      <p className="text-sm opacity-90">{insight.message}</p>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Statistical Outliers */}
      {(outliers.strengths.length > 0 || outliers.weaknesses.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Strengths */}
          {outliers.strengths.length > 0 && (
            <Card className="bg-green-500/10 border-green-500/20 p-4">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="h-4 w-4 text-green-400" />
                <h4 className="text-sm font-semibold text-green-400">Statistical Outliers (Strengths)</h4>
              </div>
              <div className="space-y-2">
                {outliers.strengths.map((metric, index) => (
                  <div key={index} className="space-y-1">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-300">{metric.name}</span>
                      <span className="text-green-400 font-medium">
                        {formatValue(metric.name, metric.value)}
                      </span>
                    </div>
                    <div className="text-xs text-green-400/60">
                      Top {(100 - metric.percentile).toFixed(0)}% • {metric.zScore > 0 ? '+' : ''}{metric.zScore.toFixed(1)}σ
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Weaknesses */}
          {outliers.weaknesses.length > 0 && (
            <Card className="bg-red-500/10 border-red-500/20 p-4">
              <div className="flex items-center gap-2 mb-3">
                <TrendingDown className="h-4 w-4 text-red-400" />
                <h4 className="text-sm font-semibold text-red-400">Statistical Outliers (Weaknesses)</h4>
              </div>
              <div className="space-y-2">
                {outliers.weaknesses.map((metric, index) => (
                  <div key={index} className="space-y-1">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-300">{metric.name}</span>
                      <span className="text-red-400 font-medium">
                        {formatValue(metric.name, metric.value)}
                      </span>
                    </div>
                    <div className="text-xs text-red-400/60">
                      Bottom {metric.percentile.toFixed(0)}% • {metric.zScore.toFixed(1)}σ
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Clutch Performance */}
      {clutchPerformance && clutchPerformance.totalClutches > 0 && (
        <Card className="bg-purple-500/10 border-purple-500/20 p-4">
          <h4 className="text-sm font-semibold text-purple-400 mb-3">Clutch Performance</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-gray-400">Overall</div>
              <div className="text-lg font-semibold text-purple-400">
                {clutchPerformance.clutchConversionRate.toFixed(1)}%
              </div>
              <div className="text-xs text-gray-500">
                {clutchPerformance.clutchesWon}/{clutchPerformance.totalClutches}
              </div>
            </div>
            {Object.entries(clutchPerformance.clutchByScenario).map(([scenario, stats]) => (
              stats.attempts > 0 && (
                <div key={scenario}>
                  <div className="text-xs text-gray-400">{scenario}</div>
                  <div className={`text-lg font-semibold ${
                    stats.rate > 40 ? 'text-green-400' : stats.rate > 25 ? 'text-yellow-400' : 'text-red-400'
                  }`}>
                    {stats.rate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-gray-500">
                    {stats.wins}/{stats.attempts}
                  </div>
                </div>
              )
            ))}
          </div>
        </Card>
      )}

      {/* All Metrics by Category */}
      <div className="space-y-4">
        <h4 className="text-sm font-semibold text-gray-400">All Metrics</h4>
        
        {['combat', 'utility', 'side_balance', 'role_distribution'].map(category => {
          const categoryMetrics = metrics.filter(m => m.category === category);
          if (categoryMetrics.length === 0) return null;

          const categoryNames: Record<string, string> = {
            combat: 'Combat Performance',
            utility: 'Utility Efficiency',
            side_balance: 'Side Specialization',
            role_distribution: 'Role Distribution'
          };

          return (
            <div key={category} className="space-y-2">
              <div className="text-xs text-gray-500 uppercase tracking-wider">{categoryNames[category]}</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
                {categoryMetrics.map((metric, index) => {
                  const maxValue = metric.name.includes('Damage') ? 100 : 100;
                  const barWidth = Math.min((metric.value / maxValue) * 100, 100);
                  const benchmarkPosition = (metric.benchmark / maxValue) * 100;
                  const isOutlier = metric.isOutlier;

                  return (
                    <motion.div
                      key={metric.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.03 }}
                      className={`space-y-1 ${isOutlier ? 'p-2 rounded-lg bg-slate-800/50' : ''}`}
                      data-testid={`metric-${metric.id}`}
                    >
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-300 flex items-center gap-1.5">
                          {metric.name}
                          {isOutlier && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400">
                              Outlier
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`font-medium ${
                            metric.value >= metric.benchmark ? 'text-green-400' : 'text-red-400'
                          }`}>
                            {formatValue(metric.name, metric.value)}
                          </span>
                          {isOutlier && (
                            <span className="text-xs text-blue-400">
                              {metric.percentile > 50 ? 'Top' : 'Bottom'} {
                                metric.percentile > 50 
                                  ? (100 - metric.percentile).toFixed(0) 
                                  : metric.percentile.toFixed(0)
                              }%
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="relative h-2 bg-gray-800 rounded-full overflow-hidden">
                        <div 
                          className="absolute top-0 bottom-0 w-0.5 bg-gray-500 z-10"
                          style={{ left: `${benchmarkPosition}%` }}
                        />
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${barWidth}%` }}
                          transition={{ duration: 0.5, delay: index * 0.03 }}
                          className={`h-full rounded-full ${
                            metric.value >= metric.benchmark
                              ? 'bg-gradient-to-r from-green-600 to-green-400' 
                              : 'bg-gradient-to-r from-red-600 to-red-400'
                          }`}
                        />
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
