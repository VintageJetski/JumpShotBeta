import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, DollarSign, TrendingUp, TrendingDown, Award, AlertCircle } from 'lucide-react';
import { useState } from 'react';
import ExpandableWidget from '../ExpandableWidget';
import { usePIVPlayers } from '@/hooks/usePIVPlayers';
import { usePIVData } from '@/hooks/usePIVData';
import { calculateRosterROI, type ROIData } from '@/lib/dashboardCalculations';
import type { TeamWithTIR } from '@/lib/calculations/types';

interface RosterROIProps {
  teamName?: string;
}

export default function RosterROI({ teamName }: RosterROIProps) {
  const [sortBy, setSortBy] = useState<'roiScore' | 'valueContribution' | 'efficiencyRating'>('roiScore');

  const { data: players = [], isLoading: loadingPlayers } = usePIVPlayers();
  const { data: teams = [], isLoading: loadingTeams } = usePIVData<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'roster-roi',
    eventFilter: 'All Events'
  });

  const isLoading = loadingPlayers || loadingTeams;
  const roiData = (!isLoading && players.length > 0 && teams.length > 0) 
    ? calculateRosterROI(players, teams, teamName)
    : [];

  if (isLoading) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardContent className="flex justify-center items-center p-12">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </CardContent>
      </Card>
    );
  }

  if (!roiData || roiData.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-green-500" />
            Roster ROI Tracker
          </CardTitle>
          <CardDescription>Player value contribution and efficiency analysis</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No ROI data available</p>
        </CardContent>
      </Card>
    );
  }

  // Sort data
  const sortedData = [...roiData].sort((a, b) => {
    if (sortBy === 'roiScore') {
      if (a.roiScore === Infinity && b.roiScore === Infinity) return 0;
      if (a.roiScore === Infinity) return -1;
      if (b.roiScore === Infinity) return 1;
      return b.roiScore - a.roiScore;
    }
    return b[sortBy] - a[sortBy];
  });

  // Take top 10 for display
  const displayData = sortedData.slice(0, 10);

  const getRatingColor = (rating: number) => {
    if (rating >= 120) return 'text-green-500';
    if (rating >= 100) return 'text-blue-500';
    if (rating >= 80) return 'text-yellow-500';
    return 'text-red-500';
  };

  const getRatingBadge = (tier: string) => {
    switch (tier) {
      case 'bargain': return 'BARGAIN';
      case 'good_value': return 'VALUE';
      case 'fair': return 'FAIR';
      case 'expensive': return 'EXPENSIVE';
      case 'overpriced': return 'OVERPRICED';
      default: return 'UNKNOWN';
    }
  };

  const getTierColor = (tier: string) => {
    switch (tier) {
      case 'bargain': return 'bg-green-500/20 text-green-400';
      case 'good_value': return 'bg-blue-500/20 text-blue-400';
      case 'fair': return 'bg-gray-500/20 text-gray-400';
      case 'expensive': return 'bg-orange-500/20 text-orange-400';
      case 'overpriced': return 'bg-red-500/20 text-red-400';
      default: return 'bg-gray-500/20 text-gray-400';
    }
  };

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-roster-roi">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <DollarSign className="h-5 w-5 text-green-500" />
          Roster ROI Tracker
        </CardTitle>
        <CardDescription>Top performers by return on investment</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Sort Controls */}
        <div className="flex gap-2 mb-4 flex-wrap">
          <button
            onClick={() => setSortBy('roiScore')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              sortBy === 'roiScore' 
                ? 'bg-blue-500 text-white' 
                : 'bg-blue-500/10 text-blue-400 hover:bg-blue-500/20'
            }`}
            data-testid="sort-roi-score"
          >
            ROI Score
          </button>
          <button
            onClick={() => setSortBy('valueContribution')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              sortBy === 'valueContribution' 
                ? 'bg-purple-500 text-white' 
                : 'bg-purple-500/10 text-purple-400 hover:bg-purple-500/20'
            }`}
            data-testid="sort-value-contribution"
          >
            TIR Impact
          </button>
          <button
            onClick={() => setSortBy('efficiencyRating')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              sortBy === 'efficiencyRating' 
                ? 'bg-amber-500 text-white' 
                : 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
            }`}
            data-testid="sort-efficiency"
          >
            Efficiency
          </button>
        </div>

        {/* ROI Table */}
        <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
          {displayData.map((player, index) => (
            <div
              key={player.playerId}
              className="flex items-center gap-3 p-3 rounded-lg bg-slate-900/40 hover:bg-slate-900/60 transition-colors border border-blue-800/20"
              data-testid={`roi-player-${player.playerId}`}
            >
              {/* Rank */}
              <div className="flex-shrink-0 w-6 text-center">
                <span className="text-sm font-bold text-blue-400">#{index + 1}</span>
              </div>

              {/* Player Info */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-sm truncate">{player.playerName}</span>
                    <span className="text-xs text-muted-foreground">({player.team})</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs flex-wrap">
                    <div className="flex items-center gap-1 whitespace-nowrap">
                      <Award className="h-3 w-3 text-blue-400 flex-shrink-0" />
                      <span className="font-medium">{player.piv.toFixed(2)}</span>
                    </div>
                    {player.price > 0 && (
                      <>
                        <span className="text-muted-foreground">•</span>
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          <DollarSign className="h-3 w-3 text-green-400 flex-shrink-0" />
                          <span className="font-medium">${(player.price / 1000).toFixed(0)}k</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Metrics */}
              <div className="flex-shrink-0 flex flex-col items-end gap-1">
                <div className={`px-2 py-0.5 rounded text-xs font-bold ${getTierColor(player.valueTier)}`}>
                  {getRatingBadge(player.valueTier)}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <div className="flex items-center gap-1">
                    {player.efficiencyRating > 100 ? (
                      <TrendingUp className="h-3 w-3 text-green-400" />
                    ) : (
                      <TrendingDown className="h-3 w-3 text-red-400" />
                    )}
                    <span className={getRatingColor(player.efficiencyRating)}>
                      {player.efficiencyRating.toFixed(0)}%
                    </span>
                  </div>
                  <span className="text-muted-foreground">|</span>
                  <span className="text-purple-400">
                    {(player.pivShare ?? 0).toFixed(1)}% TIR
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-muted-foreground">Efficiency:</span>
              <span className="ml-1">Player PIV vs Team Avg</span>
            </div>
            <div>
              <span className="text-muted-foreground">TIR Share:</span>
              <span className="ml-1">Contribution to Team Rating</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <ExpandableWidget title="Roster ROI - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
