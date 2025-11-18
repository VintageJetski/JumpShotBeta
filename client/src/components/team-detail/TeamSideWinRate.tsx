import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Shield, Swords, ShieldCheck, AlertCircle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import type { TeamRoundMetrics } from '@shared/schema';

interface TeamSideWinRateProps {
  teamName: string;
}

export default function TeamSideWinRate({ teamName }: TeamSideWinRateProps) {
  // Fetch round metrics for the team
  const { data: roundMetrics, isLoading } = useQuery<TeamRoundMetrics>({
    queryKey: [`/api/round-metrics/${encodeURIComponent(teamName)}`],
    enabled: !!teamName
  });

  // Calculate side win rates from authentic round data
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

  if (isLoading) {
    return (
      <Card className="w-full bg-gray-800 border-gray-700" data-testid="team-side-winrate-loading">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-blue-400" />
            Side Win Rate
          </CardTitle>
          <CardDescription>Loading side performance data...</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </CardContent>
      </Card>
    );
  }

  if (!roundMetrics || totalRoundsPlayed === 0) {
    return (
      <Card className="w-full bg-gray-800 border-gray-700" data-testid="team-side-winrate-empty">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-blue-400" />
            Side Win Rate
          </CardTitle>
          <CardDescription>No round data available for {teamName}</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-sm text-muted-foreground">
            Round data has not been processed for this team
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full bg-gray-800 border-gray-700" data-testid="team-side-winrate">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-blue-400" />
          Side Win Rate
        </CardTitle>
        <CardDescription>
          {teamName} - T-side vs CT-side performance ({totalRoundsPlayed} rounds)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Win Rate Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {/* T-Side */}
          <div className={`p-6 rounded-lg border ${getWinRateBg(tSideWinRate)} border-red-500/30`} data-testid="t-side-winrate-card">
            <div className="flex items-center gap-2 mb-3">
              <Swords className="h-5 w-5 text-red-400" />
              <h3 className="font-semibold text-red-400">T-Side</h3>
            </div>
            <div className="text-center">
              <div className={`text-4xl font-bold mb-2 ${getWinRateColor(tSideWinRate)}`} data-testid="t-side-winrate-value">
                {tSideWinRate.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground">
                {Math.round(tRoundsPlayed * tSideWinRate / 100)} wins / {tRoundsPlayed} rounds
              </div>
            </div>
          </div>

          {/* CT-Side */}
          <div className={`p-6 rounded-lg border ${getWinRateBg(ctSideWinRate)} border-blue-500/30`} data-testid="ct-side-winrate-card">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="h-5 w-5 text-blue-400" />
              <h3 className="font-semibold text-blue-400">CT-Side</h3>
            </div>
            <div className="text-center">
              <div className={`text-4xl font-bold mb-2 ${getWinRateColor(ctSideWinRate)}`} data-testid="ct-side-winrate-value">
                {ctSideWinRate.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground">
                {Math.round(ctRoundsPlayed * ctSideWinRate / 100)} wins / {ctRoundsPlayed} rounds
              </div>
            </div>
          </div>
        </div>

        {/* Side Preference Indicator */}
        <div className="mt-6 pt-4 border-t border-gray-700">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-400">Side Preference</span>
            <span className="text-sm font-semibold">
              {Math.abs(tSideWinRate - ctSideWinRate) < 3 
                ? 'Balanced' 
                : tSideWinRate > ctSideWinRate 
                  ? 'T-Side Favored' 
                  : 'CT-Side Favored'}
            </span>
          </div>
          
          {/* Visual bar showing side balance */}
          <div className="relative h-4 bg-gray-700 rounded-full overflow-hidden">
            <div 
              className="absolute left-0 h-full bg-red-500/50"
              style={{ width: `${(tSideWinRate / (tSideWinRate + ctSideWinRate)) * 100}%` }}
            />
            <div 
              className="absolute right-0 h-full bg-blue-500/50"
              style={{ width: `${(ctSideWinRate / (tSideWinRate + ctSideWinRate)) * 100}%` }}
            />
          </div>
          
          <div className="flex justify-between mt-2 text-xs text-gray-400">
            <span>T-Side: {tSideWinRate.toFixed(1)}%</span>
            <span>CT-Side: {ctSideWinRate.toFixed(1)}%</span>
          </div>
        </div>

        {/* Performance Insight */}
        <div className="mt-4 p-3 bg-gray-900/50 rounded-lg border border-gray-700">
          <div className="text-xs text-gray-400">
            {tSideWinRate > 52 && ctSideWinRate > 52 ? (
              <><strong className="text-green-400">Strong Overall:</strong> Team excels on both sides</>
            ) : tSideWinRate > 55 ? (
              <><strong className="text-red-400">T-Side Specialists:</strong> Particularly strong on offense</>
            ) : ctSideWinRate > 55 ? (
              <><strong className="text-blue-400">CT-Side Specialists:</strong> Particularly strong on defense</>
            ) : Math.abs(tSideWinRate - ctSideWinRate) < 3 ? (
              <><strong className="text-blue-400">Balanced:</strong> Consistent performance on both sides</>
            ) : (
              <><strong className="text-yellow-400">Developing:</strong> Room for improvement on both sides</>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
