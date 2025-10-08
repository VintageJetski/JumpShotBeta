import { Card } from '@/components/ui/card';
import { TeamAnalytics as TeamAnalyticsData } from '@/lib/teamAnalytics';
import { TrendingUp, TrendingDown, Target } from 'lucide-react';
import { motion } from 'framer-motion';

interface TeamAnalyticsProps {
  analytics: TeamAnalyticsData;
}

export default function TeamAnalytics({ analytics }: TeamAnalyticsProps) {
  const { metrics, topStrengths, topWeaknesses } = analytics;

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
    if (name.includes('Damage per Throw')) {
      return value.toFixed(1);
    }
    return `${value.toFixed(1)}%`;
  };

  return (
    <div className="space-y-6" data-testid="team-analytics">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Target className="h-5 w-5 text-blue-400" />
        <h3 className="text-lg font-semibold text-white">Team Performance Analysis</h3>
      </div>

      {/* Top Strengths & Weaknesses Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Strengths */}
        {topStrengths.length > 0 && (
          <Card className="bg-green-500/10 border-green-500/20 p-4">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-green-400" />
              <h4 className="text-sm font-semibold text-green-400">Top Strengths</h4>
            </div>
            <div className="space-y-2">
              {topStrengths.map((metric, index) => (
                <div key={index} className="flex justify-between items-center text-sm">
                  <span className="text-gray-300">{metric.name}</span>
                  <span className="text-green-400 font-medium">
                    {formatValue(metric.name, metric.value)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Weaknesses */}
        {topWeaknesses.length > 0 && (
          <Card className="bg-red-500/10 border-red-500/20 p-4">
            <div className="flex items-center gap-2 mb-3">
              <TrendingDown className="h-4 w-4 text-red-400" />
              <h4 className="text-sm font-semibold text-red-400">Areas to Improve</h4>
            </div>
            <div className="space-y-2">
              {topWeaknesses.map((metric, index) => (
                <div key={index} className="flex justify-between items-center text-sm">
                  <span className="text-gray-300">{metric.name}</span>
                  <span className="text-red-400 font-medium">
                    {formatValue(metric.name, metric.value)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* Detailed Metrics */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-gray-400">All Metrics</h4>
        {metrics.map((metric, index) => {
          const percentage = metric.value;
          const maxValue = metric.name.includes('Damage per Throw') ? 50 : 100;
          const barWidth = Math.min((percentage / maxValue) * 100, 100);
          const benchmarkPosition = (metric.benchmark / maxValue) * 100;

          return (
            <motion.div
              key={metric.name}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="space-y-1"
              data-testid={`metric-${metric.name.toLowerCase().replace(/\s+/g, '-')}`}
            >
              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-300">{metric.name}</span>
                <span className={`font-medium ${metric.isStrength ? 'text-green-400' : 'text-red-400'}`}>
                  {formatValue(metric.name, metric.value)}
                </span>
              </div>
              
              {/* Progress bar with benchmark indicator */}
              <div className="relative h-2 bg-gray-800 rounded-full overflow-hidden">
                {/* Benchmark line */}
                <div 
                  className="absolute top-0 bottom-0 w-0.5 bg-gray-500 z-10"
                  style={{ left: `${benchmarkPosition}%` }}
                  title={`Benchmark: ${metric.benchmark}${metric.name.includes('Damage') ? '' : '%'}`}
                />
                
                {/* Value bar */}
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${barWidth}%` }}
                  transition={{ duration: 0.6, delay: index * 0.05 }}
                  className={`h-full rounded-full ${
                    metric.isStrength 
                      ? 'bg-gradient-to-r from-green-600 to-green-400' 
                      : 'bg-gradient-to-r from-red-600 to-red-400'
                  }`}
                />
              </div>
              
              {/* Benchmark label */}
              <div className="text-xs text-gray-500">
                Benchmark: {formatValue(metric.name, metric.benchmark)}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
