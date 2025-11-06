import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Shield, Swords } from 'lucide-react';
import { TeamWithTIR, TeamRoundMetrics } from '@shared/schema';
import { usePIVData } from '@/hooks/usePIVData';
import { useQuery } from '@tanstack/react-query';
import ExpandableWidget from '../ExpandableWidget';

interface SideWinRateProps {
  teamId?: string | null;
}

export default function SideWinRate({ teamId }: SideWinRateProps) {
  const { data: teams = [], isLoading } = usePIVData<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'side-winrate',
    eventFilter: 'All Events'
  });

  const selectedTeam = teamId 
    ? teams.find(t => t.id === teamId || t.name === teamId)
    : null;

  // Fetch round metrics for the selected team
  const { data: roundMetrics, isLoading: isLoadingMetrics } = useQuery<TeamRoundMetrics>({
    queryKey: [`/api/round-metrics/${encodeURIComponent(selectedTeam?.name || '')}`],
    enabled: !!selectedTeam?.name
  });

  // Use authentic round data from TeamRoundMetrics
  const tSideWinRate = (roundMetrics?.overallTWinRate || 0) * 100;
  const ctSideWinRate = (roundMetrics?.overallCTWinRate || 0) * 100;
  const tRoundsPlayed = roundMetrics?.tRoundsPlayed || 0;
  const ctRoundsPlayed = roundMetrics?.ctRoundsPlayed || 0;
  const totalRoundsPlayed = tRoundsPlayed + ctRoundsPlayed;

  const getWinRateColor = (winRate: number) => {
    if (winRate >= 55) return 'text-green-400';
    if (winRate >= 50) return 'text-blue-400';
    if (winRate >= 45) return 'text-yellow-400';
    return 'text-red-400';
  };

  const getWinRateBg = (winRate: number) => {
    if (winRate >= 55) return 'bg-green-500/20';
    if (winRate >= 50) return 'bg-blue-500/20';
    if (winRate >= 45) return 'bg-yellow-500/20';
    return 'bg-red-500/20';
  };

  return (
    <ExpandableWidget title="Side Win Rate - Extended View">
      {isLoading || isLoadingMetrics ? (
        <Card data-testid="side-winrate-loading">
          <CardHeader>
            <CardTitle>Side Win Rate</CardTitle>
            <CardDescription>T-side vs CT-side performance</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          </CardContent>
        </Card>
      ) : !selectedTeam || !roundMetrics ? (
        <Card data-testid="side-winrate-empty">
          <CardHeader>
            <CardTitle>Side Win Rate</CardTitle>
            <CardDescription>
              {!selectedTeam ? 'Select a team to view side performance' : 'Loading round metrics...'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center h-64">
            <p className="text-sm text-muted-foreground">
              {!selectedTeam ? 'No team selected' : 'Fetching authentic match data...'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card data-testid="side-winrate">
          <CardHeader>
            <CardTitle className="flex items-center">
              <Shield className="mr-2 h-5 w-5 text-blue-400" />
              Side Win Rate
            </CardTitle>
            <CardDescription>
              {selectedTeam.name} - T-side vs CT-side performance
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Win Rate Cards */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              {/* T-Side */}
              <div className={`p-6 rounded-lg border ${getWinRateBg(tSideWinRate)} border-red-500/30`}>
                <div className="flex items-center gap-2 mb-3">
                  <Swords className="h-5 w-5 text-red-400" />
                  <h3 className="font-semibold text-red-400">T-Side</h3>
                </div>
                <div className="text-center">
                  <div className={`text-4xl font-bold mb-2 ${getWinRateColor(tSideWinRate)}`}>
                    {tSideWinRate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {Math.round(tRoundsPlayed * tSideWinRate / 100)} wins / {tRoundsPlayed} rounds
                  </div>
                </div>
              </div>

              {/* CT-Side */}
              <div className={`p-6 rounded-lg border ${getWinRateBg(ctSideWinRate)} border-blue-500/30`}>
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="h-5 w-5 text-blue-400" />
                  <h3 className="font-semibold text-blue-400">CT-Side</h3>
                </div>
                <div className="text-center">
                  <div className={`text-4xl font-bold mb-2 ${getWinRateColor(ctSideWinRate)}`}>
                    {ctSideWinRate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {Math.round(ctRoundsPlayed * ctSideWinRate / 100)} wins / {ctRoundsPlayed} rounds
                  </div>
                </div>
              </div>
            </div>

            {/* Analysis */}
            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-slate-900/40 border border-blue-800/20">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm font-medium text-muted-foreground">Side Preference</span>
                  <span className="text-sm font-bold">
                    {tSideWinRate > ctSideWinRate ? (
                      <span className="text-red-400">T-Sided (+{(tSideWinRate - ctSideWinRate).toFixed(1)}%)</span>
                    ) : tSideWinRate < ctSideWinRate ? (
                      <span className="text-blue-400">CT-Sided (+{(ctSideWinRate - tSideWinRate).toFixed(1)}%)</span>
                    ) : (
                      <span className="text-gray-400">Balanced</span>
                    )}
                  </span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden flex">
                  <div 
                    className="bg-red-500/80" 
                    style={{ width: `${(tSideWinRate / (tSideWinRate + ctSideWinRate)) * 100}%` }}
                  />
                  <div 
                    className="bg-blue-500/80" 
                    style={{ width: `${(ctSideWinRate / (tSideWinRate + ctSideWinRate)) * 100}%` }}
                  />
                </div>
              </div>

              <div className="p-4 rounded-lg bg-slate-900/40 border border-blue-800/20">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium text-muted-foreground">Overall Win Rate</span>
                  <span className={`text-sm font-bold ${getWinRateColor((tSideWinRate + ctSideWinRate) / 2)}`}>
                    {((tSideWinRate + ctSideWinRate) / 2).toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-slate-900/40 border border-blue-800/20">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium text-muted-foreground">Total Rounds Played</span>
                  <span className="text-sm font-bold text-blue-400">
                    {totalRoundsPlayed}
                  </span>
                </div>
              </div>
            </div>

            {/* Legend */}
            <div className="mt-6 pt-4 border-t border-blue-800/20">
              <div className="grid grid-cols-4 gap-2 text-xs text-center">
                <div>
                  <div className="w-full h-2 bg-green-500/20 rounded mb-1"></div>
                  <span className="text-green-400">Strong (&gt;55%)</span>
                </div>
                <div>
                  <div className="w-full h-2 bg-blue-500/20 rounded mb-1"></div>
                  <span className="text-blue-400">Good (50-55%)</span>
                </div>
                <div>
                  <div className="w-full h-2 bg-yellow-500/20 rounded mb-1"></div>
                  <span className="text-yellow-400">Average (45-50%)</span>
                </div>
                <div>
                  <div className="w-full h-2 bg-red-500/20 rounded mb-1"></div>
                  <span className="text-red-400">Weak (&lt;45%)</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </ExpandableWidget>
  );
}
