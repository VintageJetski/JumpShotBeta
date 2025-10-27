import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Radar, AlertCircle } from 'lucide-react';
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar as RechartsRadar, ResponsiveContainer, Legend } from 'recharts';

interface CompetitivePositioningProps {
  teams?: string[];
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

export default function CompetitivePositioning({ teams = [] }: CompetitivePositioningProps) {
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
            <Radar className="h-5 w-5 text-cyan-500" />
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

  // Take top 4 teams for clarity
  const displayTeams = positioningData.slice(0, 4);

  // Per-metric normalization: calculate min/max for each metric independently
  const metricRanges = {
    tir: {
      min: Math.min(...displayTeams.map(t => t.metrics.tir)),
      max: Math.max(...displayTeams.map(t => t.metrics.tir))
    },
    avgPIV: {
      min: Math.min(...displayTeams.map(t => t.metrics.avgPIV)),
      max: Math.max(...displayTeams.map(t => t.metrics.avgPIV))
    },
    clutchRate: {
      min: Math.min(...displayTeams.map(t => t.metrics.clutchRate)),
      max: Math.max(...displayTeams.map(t => t.metrics.clutchRate))
    },
    sideBalance: {
      min: Math.min(...displayTeams.map(t => t.metrics.sideBalance)),
      max: Math.max(...displayTeams.map(t => t.metrics.sideBalance))
    },
    tradePerformance: {
      min: Math.min(...displayTeams.map(t => t.metrics.tradePerformance)),
      max: Math.max(...displayTeams.map(t => t.metrics.tradePerformance))
    }
  };

  // Normalize function: maps value to 0-100 scale based on metric's range
  const normalize = (value: number, min: number, max: number) => {
    if (max === min) return 50; // If all values are same, put in middle
    return ((value - min) / (max - min)) * 100;
  };

  // Transform data for radar chart with normalized values
  const radarData = [
    {
      metric: 'TIR',
      ...Object.fromEntries(displayTeams.map(t => [
        t.team, 
        normalize(t.metrics.tir, metricRanges.tir.min, metricRanges.tir.max)
      ]))
    },
    {
      metric: 'Avg PIV',
      ...Object.fromEntries(displayTeams.map(t => [
        t.team, 
        normalize(t.metrics.avgPIV, metricRanges.avgPIV.min, metricRanges.avgPIV.max)
      ]))
    },
    {
      metric: 'Clutch %',
      ...Object.fromEntries(displayTeams.map(t => [
        t.team, 
        normalize(t.metrics.clutchRate, metricRanges.clutchRate.min, metricRanges.clutchRate.max)
      ]))
    },
    {
      metric: 'Side Balance',
      ...Object.fromEntries(displayTeams.map(t => [
        t.team, 
        normalize(t.metrics.sideBalance, metricRanges.sideBalance.min, metricRanges.sideBalance.max)
      ]))
    },
    {
      metric: 'Trade Perf',
      ...Object.fromEntries(displayTeams.map(t => [
        t.team, 
        normalize(t.metrics.tradePerformance, metricRanges.tradePerformance.min, metricRanges.tradePerformance.max)
      ]))
    }
  ];

  const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b'];

  return (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-competitive-positioning">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Radar className="h-5 w-5 text-cyan-500" />
          Competitive Positioning
        </CardTitle>
        <CardDescription>
          {teams.length > 0 ? 'Selected teams comparison' : 'Top teams multi-metric analysis'}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Radar Chart */}
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData}>
              <PolarGrid stroke="#1e3a8a" strokeOpacity={0.3} />
              <PolarAngleAxis 
                dataKey="metric" 
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                stroke="#1e3a8a"
              />
              <PolarRadiusAxis 
                angle={90} 
                domain={[0, 100]}
                tick={{ fill: '#64748b', fontSize: 10 }}
                stroke="#1e3a8a"
              />
              {displayTeams.map((team, index) => (
                <RechartsRadar
                  key={team.team}
                  name={team.team}
                  dataKey={team.team}
                  stroke={colors[index]}
                  fill={colors[index]}
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              ))}
              <Legend 
                wrapperStyle={{ fontSize: '12px' }}
                iconType="circle"
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        {/* Detailed Metrics */}
        <div className="mt-4 space-y-3 max-h-[200px] overflow-y-auto pr-2">
          {displayTeams.map((team, index) => (
            <div
              key={team.team}
              className="p-3 rounded-lg bg-slate-900/40 border-2"
              style={{ borderColor: `${colors[index]}40` }}
              data-testid={`positioning-team-${team.team}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: colors[index] }}
                  />
                  <span className="font-semibold text-sm">{team.team}</span>
                </div>
                <span className="text-xs text-muted-foreground">
                  TIR: {team.raw.tir.toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2 text-xs">
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5 truncate">TIR</div>
                  <div className="font-medium">{team.metrics.tir.toFixed(1)}</div>
                </div>
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5 truncate">PIV</div>
                  <div className="font-medium">{team.metrics.avgPIV.toFixed(1)}</div>
                </div>
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5 truncate">Clutch</div>
                  <div className="font-medium">{team.metrics.clutchRate.toFixed(0)}%</div>
                </div>
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5 truncate">Balance</div>
                  <div className="font-medium">{team.metrics.sideBalance.toFixed(0)}%</div>
                </div>
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5 truncate">Trade</div>
                  <div className="font-medium">{team.metrics.tradePerformance.toFixed(0)}%</div>
                </div>
              </div>
            </div>
          ))}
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
              <span className="font-medium text-orange-400">Trade:</span> Trade Kill Efficiency
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
