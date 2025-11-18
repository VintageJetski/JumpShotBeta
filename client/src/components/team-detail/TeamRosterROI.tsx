import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, DollarSign, TrendingUp, Award, AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { usePIVDataWithFilters } from '@/hooks/usePIVDataWithFilters';
import { calculateRosterROI } from '@/lib/dashboardCalculations';
import type { TeamWithTIR, PlayerWithPIV } from '@/lib/calculations/types';

interface TeamRosterROIProps {
  teamName: string;
}

export default function TeamRosterROI({ teamName }: TeamRosterROIProps) {
  const [sortBy, setSortBy] = useState<'roiScore' | 'valueContribution' | 'efficiencyRating'>('roiScore');

  const { data: players = [], isLoading: loadingPlayers } = usePIVDataWithFilters<PlayerWithPIV[]>({
    endpoint: '/api/players',
    queryKeySuffix: 'team-roi'
  });

  const { data: teams = [], isLoading: loadingTeams } = usePIVDataWithFilters<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'team-roi-teams'
  });

  const isLoading = loadingPlayers || loadingTeams;
  const roiData = (!isLoading && players.length > 0 && teams.length > 0) 
    ? calculateRosterROI(players, teams, teamName)
    : [];

  if (isLoading) {
    return (
      <Card className="w-full bg-gray-800 border-gray-700" data-testid="team-roster-roi-loading">
        <CardContent className="flex justify-center items-center p-12">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </CardContent>
      </Card>
    );
  }

  if (!roiData || roiData.length === 0) {
    return (
      <Card className="w-full bg-gray-800 border-gray-700" data-testid="team-roster-roi-empty">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-green-500" />
            Roster ROI Tracker
          </CardTitle>
          <CardDescription>Player value contribution and efficiency analysis</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No ROI data available for this team</p>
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

  const getValueTierColor = (tier: string) => {
    switch(tier) {
      case 'bargain': return 'text-green-400 bg-green-500/20';
      case 'good_value': return 'text-blue-400 bg-blue-500/20';
      case 'fair': return 'text-yellow-400 bg-yellow-500/20';
      case 'expensive': return 'text-orange-400 bg-orange-500/20';
      case 'overpriced': return 'text-red-400 bg-red-500/20';
      default: return 'text-gray-400 bg-gray-500/20';
    }
  };

  const getValueTierLabel = (tier: string) => {
    switch(tier) {
      case 'bargain': return 'Bargain';
      case 'good_value': return 'Good Value';
      case 'fair': return 'Fair';
      case 'expensive': return 'Expensive';
      case 'overpriced': return 'Overpriced';
      default: return 'Unknown';
    }
  };

  return (
    <Card className="w-full bg-gray-800 border-gray-700" data-testid="team-roster-roi">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <DollarSign className="h-5 w-5 text-green-500" />
          Roster ROI Tracker
        </CardTitle>
        <CardDescription>Player value contribution and efficiency for {teamName}</CardDescription>
      </CardHeader>
      <CardContent>
        {/* Sort Controls */}
        <div className="flex gap-2 mb-4 flex-wrap">
          <button
            onClick={() => setSortBy('roiScore')}
            className={`px-3 py-1 rounded text-sm transition-colors ${
              sortBy === 'roiScore' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
            data-testid="sort-roi-score"
          >
            Sort by ROI Score
          </button>
          <button
            onClick={() => setSortBy('valueContribution')}
            className={`px-3 py-1 rounded text-sm transition-colors ${
              sortBy === 'valueContribution' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
            data-testid="sort-value-contribution"
          >
            Sort by Value
          </button>
          <button
            onClick={() => setSortBy('efficiencyRating')}
            className={`px-3 py-1 rounded text-sm transition-colors ${
              sortBy === 'efficiencyRating' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
            data-testid="sort-efficiency"
          >
            Sort by Efficiency
          </button>
        </div>

        {/* Player ROI List */}
        <div className="space-y-3">
          {sortedData.map((player, index) => (
            <div
              key={player.playerId}
              className="p-4 bg-gray-900/50 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors"
              data-testid={`roi-player-${player.playerId}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-700 text-sm font-semibold">
                    {index + 1}
                  </div>
                  <div>
                    <div className="font-semibold text-white">{player.playerName}</div>
                    <div className="text-xs text-gray-400">PIV: {player.piv.toFixed(2)}</div>
                  </div>
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-semibold ${getValueTierColor(player.valueTier)}`}>
                  {getValueTierLabel(player.valueTier)}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                <div>
                  <div className="text-xs text-gray-400">ROI Score</div>
                  <div className="text-sm font-semibold text-white">
                    {player.roiScore === Infinity ? '∞' : player.roiScore.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-400">Value Contribution</div>
                  <div className="text-sm font-semibold text-green-400">
                    {player.valueContribution.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-400">Efficiency</div>
                  <div className="text-sm font-semibold text-blue-400">
                    {player.efficiencyRating.toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-400">Price/PIV</div>
                  <div className="text-sm font-semibold text-yellow-400">
                    {player.pricePerPIV === Infinity ? 'N/A' : `$${(player.pricePerPIV / 1000).toFixed(0)}k`}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="mt-6 pt-4 border-t border-gray-700">
          <div className="text-xs text-gray-400 space-y-1">
            <div><strong>ROI Score:</strong> PIV per dollar spent (higher is better)</div>
            <div><strong>Value Contribution:</strong> Player's share of team TIR</div>
            <div><strong>Efficiency:</strong> PIV vs team average (%)</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
