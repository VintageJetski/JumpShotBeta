import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, TrendingUp, TrendingDown, Minus, Zap, AlertCircle } from 'lucide-react';
import ExpandableWidget from '../ExpandableWidget';

interface MomentumTrackerProps {
  teamName?: string;
  eventCount?: number;
  disableExpand?: boolean;
}

interface MomentumData {
  team: string;
  currentTIR: number;
  currentAvgPIV: number;
  avgTIR: number;
  momentumDirection: 'up' | 'down' | 'stable';
  momentumStrength: number;
  pivVariance: number;
  recentEvents: any[];
  trend: '+' | '-' | '=';
}

export default function MomentumTracker({ teamName, eventCount = 3, disableExpand = false }: MomentumTrackerProps) {
  const { data: momentumData = [], isLoading } = useQuery<MomentumData[]>({
    queryKey: ['/api/dashboard/momentum', teamName, eventCount],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (teamName) params.append('teamName', teamName);
      params.append('eventCount', eventCount.toString());
      
      const url = `/api/dashboard/momentum?${params.toString()}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch momentum data');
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

  if (!momentumData || momentumData.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-yellow-500" />
            Momentum Tracker
          </CardTitle>
          <CardDescription>Team performance trends and momentum</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No momentum data available</p>
        </CardContent>
      </Card>
    );
  }

  // Take top 8 teams by momentum strength
  const displayData = momentumData.slice(0, 8);

  const getMomentumIcon = (direction: string) => {
    if (direction === 'up') return <TrendingUp className="h-4 w-4 text-green-500" />;
    if (direction === 'down') return <TrendingDown className="h-4 w-4 text-red-500" />;
    return <Minus className="h-4 w-4 text-gray-500" />;
  };

  const getMomentumColor = (direction: string) => {
    if (direction === 'up') return 'bg-green-500/20 border-green-500/30 text-green-400';
    if (direction === 'down') return 'bg-red-500/20 border-red-500/30 text-red-400';
    return 'bg-gray-500/20 border-gray-500/30 text-gray-400';
  };

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-momentum-tracker">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Zap className="h-5 w-5 text-yellow-500" />
          Momentum Tracker
        </CardTitle>
        <CardDescription>Current performance trends vs league average</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
          {displayData.map((team) => (
            <div
              key={team.team}
              className={`p-4 rounded-lg border-2 transition-all ${getMomentumColor(team.momentumDirection)}`}
              data-testid={`momentum-team-${team.team}`}
            >
              {/* Team Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  {getMomentumIcon(team.momentumDirection)}
                  <span className="font-semibold text-sm">{team.team}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium px-2 py-1 rounded bg-black/30">
                    {team.trend === '+' ? '↗' : team.trend === '-' ? '↘' : '→'} {team.momentumStrength.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-black/20 rounded-md p-2">
                  <div className="text-xs text-muted-foreground mb-1">Current TIR</div>
                  <div className="text-lg font-bold">{team.currentTIR.toFixed(2)}</div>
                </div>
                <div className="bg-black/20 rounded-md p-2">
                  <div className="text-xs text-muted-foreground mb-1">Avg PIV</div>
                  <div className="text-lg font-bold">{team.currentAvgPIV.toFixed(2)}</div>
                </div>
                <div className="bg-black/20 rounded-md p-2">
                  <div className="text-xs text-muted-foreground mb-1">vs League</div>
                  <div className={`text-lg font-bold ${
                    team.currentTIR > team.avgTIR ? 'text-green-400' :
                    team.currentTIR < team.avgTIR ? 'text-red-400' : 'text-gray-400'
                  }`}>
                    {team.currentTIR > team.avgTIR ? '+' : ''}{((team.currentTIR - team.avgTIR) / team.avgTIR * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="flex items-center gap-4 text-xs flex-wrap">
            <div className="flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-green-500" />
              <span className="text-muted-foreground">Above Average</span>
            </div>
            <div className="flex items-center gap-1">
              <TrendingDown className="h-3 w-3 text-red-500" />
              <span className="text-muted-foreground">Below Average</span>
            </div>
            <div className="flex items-center gap-1">
              <Minus className="h-3 w-3 text-gray-500" />
              <span className="text-muted-foreground">Neutral</span>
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
    <ExpandableWidget title="Momentum Tracker - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
