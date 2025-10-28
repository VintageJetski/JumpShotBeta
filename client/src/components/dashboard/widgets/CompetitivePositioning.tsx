import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, BarChart3, AlertCircle, ArrowUpDown } from 'lucide-react';
import { useState } from 'react';
import ExpandableWidget from '../ExpandableWidget';

interface CompetitivePositioningProps {
  teams?: string[];
  disableExpand?: boolean;
}

interface PositioningData {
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

type MetricKey = 'tir' | 'avgPIV' | 'clutchRate' | 'sideBalance' | 'tradePerformance';
type SortConfig = { key: MetricKey; direction: 'asc' | 'desc' } | null;

export default function CompetitivePositioning({ teams = [], disableExpand = false }: CompetitivePositioningProps) {
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);

  const { data: positioningData = [], isLoading } = useQuery<PositioningData[]>({
    queryKey: ['/api/dashboard/positioning', teams],
    queryFn: async () => {
      const params = teams.length > 0 ? `?teams=${teams.join(',')}` : '';
      const url = `/api/dashboard/positioning${params}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch positioning data');
      return response.json();
    }
  });

  if (isLoading) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardContent className="flex justify-center items-center p-12">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </CardContent>
      </Card>
    );
  }

  if (!positioningData || positioningData.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-cyan-500" />
            Competitive Positioning
          </CardTitle>
          <CardDescription>Multi-dimensional team comparison</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No positioning data available</p>
        </CardContent>
      </Card>
    );
  }

  // Per-metric normalization: calculate min/max for each metric independently
  const metricRanges = {
    tir: {
      min: Math.min(...positioningData.map(t => t.metrics.tir)),
      max: Math.max(...positioningData.map(t => t.metrics.tir))
    },
    avgPIV: {
      min: Math.min(...positioningData.map(t => t.metrics.avgPIV)),
      max: Math.max(...positioningData.map(t => t.metrics.avgPIV))
    },
    clutchRate: {
      min: Math.min(...positioningData.map(t => t.metrics.clutchRate)),
      max: Math.max(...positioningData.map(t => t.metrics.clutchRate))
    },
    sideBalance: {
      min: Math.min(...positioningData.map(t => t.metrics.sideBalance)),
      max: Math.max(...positioningData.map(t => t.metrics.sideBalance))
    },
    tradePerformance: {
      min: Math.min(...positioningData.map(t => t.metrics.tradePerformance)),
      max: Math.max(...positioningData.map(t => t.metrics.tradePerformance))
    }
  };

  // Normalize function: maps value to 0-100 scale based on metric's range
  const normalize = (value: number, min: number, max: number) => {
    if (max === min) return 50;
    return ((value - min) / (max - min)) * 100;
  };

  // Get color based on normalized value (0-100) with continuous gradient
  const getColor = (normalizedValue: number) => {
    // Interpolate from Red (0) → Yellow (50) → Green (100)
    // Using HSL color space for smooth transitions
    
    let h: number, s: number, l: number;
    
    if (normalizedValue <= 50) {
      // Red (0°) to Yellow (60°)
      const t = normalizedValue / 50; // 0 to 1
      h = 0 + (60 * t); // 0° to 60°
      s = 80; // High saturation
      l = 40 + (10 * t); // 40% to 50% lightness
    } else {
      // Yellow (60°) to Green (120°)
      const t = (normalizedValue - 50) / 50; // 0 to 1
      h = 60 + (60 * t); // 60° to 120°
      s = 80 - (15 * t); // 80% to 65% saturation
      l = 50 + (5 * t); // 50% to 55% lightness
    }
    
    return `hsl(${h}, ${s}%, ${l}%)`;
  };

  // Sort teams based on current sort config
  const sortedData = [...positioningData].sort((a, b) => {
    if (!sortConfig) return 0;
    
    const aValue = a.metrics[sortConfig.key];
    const bValue = b.metrics[sortConfig.key];
    
    if (sortConfig.direction === 'asc') {
      return aValue - bValue;
    } else {
      return bValue - aValue;
    }
  });

  const handleSort = (key: MetricKey) => {
    setSortConfig(current => {
      if (!current || current.key !== key) {
        return { key, direction: 'desc' };
      }
      if (current.direction === 'desc') {
        return { key, direction: 'asc' };
      }
      return null;
    });
  };

  const metrics = [
    { key: 'tir' as MetricKey, label: 'TIR', format: (v: number) => v.toFixed(1), color: '#3b82f6' },
    { key: 'avgPIV' as MetricKey, label: 'Avg PIV', format: (v: number) => v.toFixed(2), color: '#8b5cf6' },
    { key: 'clutchRate' as MetricKey, label: 'Clutch %', format: (v: number) => `${v.toFixed(0)}%`, color: '#10b981' },
    { key: 'sideBalance' as MetricKey, label: 'Side Balance', format: (v: number) => `${v.toFixed(0)}%`, color: '#f59e0b' },
    { key: 'tradePerformance' as MetricKey, label: 'Trade Perf', format: (v: number) => `${v.toFixed(0)}%`, color: '#ef4444' }
  ];

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-competitive-positioning">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <BarChart3 className="h-5 w-5 text-cyan-500" />
          Competitive Positioning
        </CardTitle>
        <CardDescription>
          {teams.length > 0 ? 'Selected teams comparison' : 'Multi-metric performance heatmap'}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Performance Heatmap Matrix */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-blue-800/30">
                <th className="text-left p-2 text-xs font-semibold text-blue-300 sticky left-0 bg-card/60 backdrop-blur-sm z-10">
                  Team
                </th>
                {metrics.map(metric => (
                  <th 
                    key={metric.key}
                    className="p-2 text-center text-xs font-semibold cursor-pointer hover:bg-blue-950/20 transition-colors group"
                    onClick={() => handleSort(metric.key)}
                    data-testid={`sort-${metric.key}`}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span style={{ color: metric.color }}>{metric.label}</span>
                      <ArrowUpDown className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    {sortConfig?.key === metric.key && (
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        {sortConfig.direction === 'desc' ? '↓' : '↑'}
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedData.map((team, teamIndex) => (
                <tr 
                  key={team.team}
                  className="border-b border-blue-800/10 hover:bg-blue-950/10 transition-colors"
                  data-testid={`positioning-team-${team.team}`}
                >
                  <td className="p-2 text-sm font-semibold sticky left-0 bg-card/60 backdrop-blur-sm z-10">
                    {team.team}
                  </td>
                  {metrics.map(metric => {
                    const value = team.metrics[metric.key];
                    const normalizedValue = normalize(
                      value,
                      metricRanges[metric.key].min,
                      metricRanges[metric.key].max
                    );
                    const bgColor = getColor(normalizedValue);
                    
                    return (
                      <td 
                        key={metric.key}
                        className="p-2 text-center text-sm font-medium transition-all"
                        style={{ backgroundColor: bgColor }}
                        data-testid={`cell-${team.team}-${metric.key}`}
                      >
                        {metric.format(value)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Legend - Continuous Gradient */}
        <div className="mt-4 flex items-center justify-center gap-3 text-xs">
          <span className="text-muted-foreground">Performance:</span>
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Weak</span>
            <div 
              className="w-24 h-4 rounded"
              style={{ 
                background: 'linear-gradient(to right, hsl(0, 80%, 40%), hsl(60, 80%, 50%), hsl(120, 65%, 55%))' 
              }} 
            />
            <span className="text-muted-foreground">Strong</span>
          </div>
        </div>

        {/* Metric Descriptions */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
            <div>
              <span className="font-medium text-blue-400">TIR:</span> Team Impact Rating
            </div>
            <div>
              <span className="font-medium text-purple-400">PIV:</span> Player Impact Value
            </div>
            <div>
              <span className="font-medium text-green-400">Clutch:</span> Clutch Win Rate
            </div>
            <div>
              <span className="font-medium text-yellow-400">Balance:</span> T/CT Side Balance
            </div>
            <div className="col-span-2">
              <span className="font-medium text-red-400">Trade:</span> Trade Kill Efficiency
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  if (disableExpand) {
    return widgetContent;
  }

  return (
    <ExpandableWidget title="Competitive Positioning - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
