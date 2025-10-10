import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, TrendingDown, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';

export interface TeamDeficiency {
  metric: string;
  name: string;
  currentValue: number;
  benchmark: number;
  deficit: number;
  severity: 'critical' | 'high' | 'medium' | 'low';
  flag: string;
  priority: number;
}

export interface DeficiencyAnalysis {
  deficiencies: TeamDeficiency[];
  topThreeDeficiencies: TeamDeficiency[];
  strengths: TeamDeficiency[];
}

interface DeficiencyPanelProps {
  analysis: DeficiencyAnalysis | null;
  isLoading?: boolean;
}

const severityColors = {
  critical: {
    bg: 'bg-red-900/30',
    border: 'border-red-500/40',
    text: 'text-red-400',
    bar: 'bg-red-500',
    badge: 'bg-red-500/20 text-red-400 border-red-500/30'
  },
  high: {
    bg: 'bg-orange-900/30',
    border: 'border-orange-500/40',
    text: 'text-orange-400',
    bar: 'bg-orange-500',
    badge: 'bg-orange-500/20 text-orange-400 border-orange-500/30'
  },
  medium: {
    bg: 'bg-yellow-900/30',
    border: 'border-yellow-500/40',
    text: 'text-yellow-400',
    bar: 'bg-yellow-500',
    badge: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
  },
  low: {
    bg: 'bg-blue-900/30',
    border: 'border-blue-500/40',
    text: 'text-blue-400',
    bar: 'bg-blue-500',
    badge: 'bg-blue-500/20 text-blue-400 border-blue-500/30'
  }
};

const formatValue = (metric: string, value: number): string => {
  if (metric.includes('PIV') || metric.includes('Avg')) {
    return value.toFixed(2);
  }
  return `${value.toFixed(1)}%`;
};

export default function DeficiencyPanel({ analysis, isLoading }: DeficiencyPanelProps) {
  if (isLoading) {
    return (
      <Card className="bg-slate-900/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="text-slate-400 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            Team Weaknesses
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-3">
            <div className="h-16 bg-slate-800/50 rounded"></div>
            <div className="h-16 bg-slate-800/50 rounded"></div>
            <div className="h-16 bg-slate-800/50 rounded"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!analysis || analysis.deficiencies.length === 0) {
    return (
      <Card className="bg-green-900/20 border-green-500/30">
        <CardHeader>
          <CardTitle className="text-green-400 flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            No Major Weaknesses
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-green-300/80 text-sm">
            This lineup meets or exceeds all performance benchmarks. No critical deficiencies detected.
          </p>
        </CardContent>
      </Card>
    );
  }

  const topThree = analysis.topThreeDeficiencies.slice(0, 3);

  return (
    <Card className="bg-slate-900/50 border-slate-700/50" data-testid="deficiency-panel">
      <CardHeader>
        <CardTitle className="text-orange-400 flex items-center gap-2">
          <TrendingDown className="h-5 w-5" />
          Team Weaknesses ({analysis.deficiencies.length} Issues)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {topThree.map((deficiency, index) => {
          const colors = severityColors[deficiency.severity];
          const percentage = (deficiency.currentValue / deficiency.benchmark) * 100;
          
          return (
            <motion.div
              key={deficiency.metric}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`p-3 rounded-lg border ${colors.bg} ${colors.border}`}
              data-testid={`deficiency-${deficiency.metric}`}
            >
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge 
                      className={`uppercase text-xs ${colors.badge} border`}
                      data-testid={`badge-severity-${deficiency.severity}`}
                    >
                      {deficiency.severity}
                    </Badge>
                    <span className={`text-sm font-medium ${colors.text}`}>
                      {deficiency.flag}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{deficiency.name}</p>
                </div>
                <div className="text-right">
                  <span className={`text-2xl font-bold ${colors.text}`}>
                    {formatValue(deficiency.metric, deficiency.currentValue)}
                  </span>
                  <p className="text-xs text-slate-500">
                    Target: {formatValue(deficiency.metric, deficiency.benchmark)}
                  </p>
                </div>
              </div>
              
              {/* Progress bar showing current vs benchmark */}
              <div className="mt-2">
                <div className="bg-slate-800/50 rounded-full h-2 overflow-hidden">
                  <div 
                    className={`h-2 rounded-full transition-all duration-500 ${colors.bar}`}
                    style={{ width: `${Math.min(100, percentage)}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-slate-500">
                    {percentage.toFixed(0)}% of target
                  </span>
                  <span className="text-xs text-slate-500">
                    Deficit: {formatValue(deficiency.metric, deficiency.deficit)}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
        
        {analysis.deficiencies.length > 3 && (
          <p className="text-xs text-slate-500 text-center pt-2">
            + {analysis.deficiencies.length - 3} more issues
          </p>
        )}
      </CardContent>
    </Card>
  );
}
