import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, AlertTriangle } from 'lucide-react';
import { PlayerWithPIV } from '@shared/schema';
import { apiRequest } from '@/lib/queryClient';

interface DeficiencyHeatmapProps {
  teamId?: string | null;
}

interface DeficiencyAnalysis {
  deficiencies: Array<{
    playerId: string;
    playerName: string;
    metric: string;
    currentValue: number;
    baseline: number;
    severity: 'critical' | 'moderate' | 'minor';
  }>;
  criticalCount: number;
  moderateCount: number;
  minorCount: number;
}

const DEFICIENCY_METRICS = [
  '1v1 Clutch',
  '1v2 Clutch',
  '1v3 Clutch',
  'Overall Clutch',
  'Opening Duels',
  'Multi-kills',
  'Trade Efficiency'
];

export default function DeficiencyHeatmap({ teamId }: DeficiencyHeatmapProps) {
  const { data: allPlayers = [], isLoading: loadingPlayers } = useQuery<PlayerWithPIV[]>({
    queryKey: ['/api/enhanced/players'],
  });

  const teamPlayers = teamId 
    ? allPlayers.filter(p => p.team === teamId)
    : allPlayers;

  const { data: deficiencyData, isLoading: loadingDeficiencies } = useQuery<DeficiencyAnalysis>({
    queryKey: ['/api/scout/analyze-deficiencies', teamId],
    queryFn: async () => {
      if (teamPlayers.length === 0) {
        return {
          deficiencies: [],
          criticalCount: 0,
          moderateCount: 0,
          minorCount: 0
        };
      }
      
      const response = await apiRequest('/api/scout/analyze-deficiencies', {
        method: 'POST',
        body: JSON.stringify({ players: teamPlayers }),
        headers: { 'Content-Type': 'application/json' }
      });
      return response;
    },
    enabled: teamPlayers.length > 0,
  });

  const isLoading = loadingPlayers || loadingDeficiencies;

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500/80';
      case 'moderate': return 'bg-orange-500/80';
      case 'minor': return 'bg-yellow-500/80';
      default: return 'bg-gray-500/50';
    }
  };

  const getPlayerDeficiency = (playerName: string, metric: string) => {
    if (!deficiencyData) return null;
    return deficiencyData.deficiencies.find(
      d => d.playerName === playerName && d.metric === metric
    );
  };

  if (isLoading) {
    return (
      <Card data-testid="deficiency-heatmap-loading">
        <CardHeader>
          <CardTitle>Deficiency Heatmap</CardTitle>
          <CardDescription>Player weakness analysis</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </CardContent>
      </Card>
    );
  }

  if (teamPlayers.length === 0) {
    return (
      <Card data-testid="deficiency-heatmap-empty">
        <CardHeader>
          <CardTitle>Deficiency Heatmap</CardTitle>
          <CardDescription>No team selected</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <p className="text-sm text-muted-foreground">Select a team to view deficiencies</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="deficiency-heatmap">
      <CardHeader>
        <CardTitle className="flex items-center">
          <AlertTriangle className="mr-2 h-5 w-5 text-orange-400" />
          Deficiency Heatmap
        </CardTitle>
        <CardDescription>
          {deficiencyData?.criticalCount || 0} critical, {deficiencyData?.moderateCount || 0} moderate, {deficiencyData?.minorCount || 0} minor
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="text-left text-xs font-medium text-blue-300 p-2 border-b border-blue-800/30">
                  Player
                </th>
                {DEFICIENCY_METRICS.map(metric => (
                  <th 
                    key={metric} 
                    className="text-center text-xs font-medium text-blue-300 p-2 border-b border-blue-800/30"
                  >
                    {metric}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {teamPlayers.slice(0, 10).map((player, idx) => (
                <tr key={player.id} className={idx % 2 === 0 ? 'bg-slate-900/20' : ''}>
                  <td className="text-sm text-blue-100 p-2 border-b border-blue-800/20">
                    {player.name}
                  </td>
                  {DEFICIENCY_METRICS.map(metric => {
                    const deficiency = getPlayerDeficiency(player.name, metric);
                    return (
                      <td 
                        key={metric} 
                        className="p-1 border-b border-blue-800/20"
                        data-testid={`heatmap-cell-${player.name}-${metric}`}
                      >
                        {deficiency ? (
                          <div 
                            className={`w-full h-8 rounded flex items-center justify-center ${getSeverityColor(deficiency.severity)}`}
                            title={`${deficiency.currentValue.toFixed(1)}% (baseline: ${deficiency.baseline}%)`}
                          >
                            <span className="text-xs text-white font-medium">
                              {deficiency.currentValue.toFixed(0)}%
                            </span>
                          </div>
                        ) : (
                          <div className="w-full h-8 rounded bg-green-500/20 flex items-center justify-center">
                            <span className="text-xs text-green-400">✓</span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        <div className="mt-4 flex gap-4 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-red-500/80"></div>
            <span className="text-blue-300">Critical</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-orange-500/80"></div>
            <span className="text-blue-300">Moderate</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-yellow-500/80"></div>
            <span className="text-blue-300">Minor</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-green-500/20"></div>
            <span className="text-blue-300">Above Baseline</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
