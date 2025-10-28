import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Target, AlertTriangle, CheckCircle, AlertCircle } from 'lucide-react';
import ExpandableWidget from '../ExpandableWidget';

interface ConsistencyIndexProps {
  teamName?: string;
  disableExpand?: boolean;
}

interface PlayerConsistency {
  playerId: string;
  playerName: string;
  team: string;
  piv: number;
  teamAvgPIV: number;
  pivDeviation: number;
  consistencyScore: number;
  riskCategory: 'low' | 'medium' | 'high';
  quadrant: string;
}

interface TeamConsistency {
  team: string;
  tir: number;
  avgPIV: number;
  stdDev: number;
  variance: number;
  consistencyScore: number;
  playerCount: number;
}

interface ConsistencyResponse {
  players: PlayerConsistency[];
  teams: TeamConsistency[];
}

export default function ConsistencyIndex({ teamName, disableExpand = false }: ConsistencyIndexProps) {
  const { data, isLoading } = useQuery<ConsistencyResponse>({
    queryKey: ['/api/dashboard/consistency', teamName],
    queryFn: async () => {
      const url = teamName 
        ? `/api/dashboard/consistency?teamName=${encodeURIComponent(teamName)}`
        : '/api/dashboard/consistency';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch consistency data');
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

  if (!data || (data.players.length === 0 && data.teams.length === 0)) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-purple-500" />
            Performance Consistency
          </CardTitle>
          <CardDescription>Player and team variance analysis</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No consistency data available</p>
        </CardContent>
      </Card>
    );
  }

  const getRiskIcon = (category: string) => {
    if (category === 'low') return <CheckCircle className="h-4 w-4 text-green-500" />;
    if (category === 'medium') return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
    return <AlertTriangle className="h-4 w-4 text-red-500" />;
  };

  const getRiskColor = (category: string) => {
    if (category === 'low') return 'bg-green-500/20 border-green-500/30 text-green-400';
    if (category === 'medium') return 'bg-yellow-500/20 border-yellow-500/30 text-yellow-400';
    return 'bg-red-500/20 border-red-500/30 text-red-400';
  };

  // Sort players by consistency score (high to low)
  const sortedPlayers = [...data.players].sort((a, b) => b.consistencyScore - a.consistencyScore);
  const topPlayers = sortedPlayers.slice(0, 8);

  // Sort teams by consistency score
  const sortedTeams = [...data.teams].sort((a, b) => b.consistencyScore - a.consistencyScore);

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-consistency-index">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Target className="h-5 w-5 text-purple-500" />
          Performance Consistency
        </CardTitle>
        <CardDescription>
          {teamName ? `${teamName} consistency analysis` : 'Top consistent performers'}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Team Summary if single team */}
        {teamName && sortedTeams.length > 0 && (
          <div className="mb-4 p-4 rounded-lg bg-slate-900/40 border border-blue-800/20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Team Consistency</span>
              <span className="text-lg font-bold text-purple-400">
                {sortedTeams[0].consistencyScore.toFixed(0)}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-muted-foreground">Std Dev</div>
                <div className="font-medium">{sortedTeams[0].stdDev.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Avg PIV</div>
                <div className="font-medium">{sortedTeams[0].avgPIV.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">TIR</div>
                <div className="font-medium">{sortedTeams[0].tir.toFixed(2)}</div>
              </div>
            </div>
          </div>
        )}

        {/* Player Consistency List */}
        <div className="space-y-2 max-h-[350px] overflow-y-auto pr-2">
          {topPlayers.map((player) => (
            <div
              key={player.playerId}
              className={`p-3 rounded-lg border-2 transition-all ${getRiskColor(player.riskCategory)}`}
              data-testid={`consistency-player-${player.playerId}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {getRiskIcon(player.riskCategory)}
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{player.playerName}</div>
                    <div className="text-xs text-muted-foreground truncate">{player.team}</div>
                  </div>
                </div>
                <div className="flex-shrink-0 text-right">
                  <div className="text-lg font-bold">{player.consistencyScore.toFixed(0)}%</div>
                  <div className="text-xs uppercase font-medium">{player.riskCategory}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5">PIV</div>
                  <div className="font-medium">{player.piv.toFixed(2)}</div>
                </div>
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5">Team Avg</div>
                  <div className="font-medium">{player.teamAvgPIV.toFixed(2)}</div>
                </div>
                <div className="bg-black/20 rounded p-2">
                  <div className="text-muted-foreground mb-0.5">Deviation</div>
                  <div className={`font-medium ${player.pivDeviation < 0.3 ? 'text-green-400' : 'text-yellow-400'}`}>
                    {player.pivDeviation.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Risk Categories Legend */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="flex items-center gap-1">
              <CheckCircle className="h-3 w-3 text-green-500" />
              <span className="text-muted-foreground">Low Risk (80%+)</span>
            </div>
            <div className="flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 text-yellow-500" />
              <span className="text-muted-foreground">Med Risk (60-80%)</span>
            </div>
            <div className="flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 text-red-500" />
              <span className="text-muted-foreground">High Risk {'(<60%)'}</span>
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
    <ExpandableWidget title="Consistency Index - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
