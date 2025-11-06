import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, AlertTriangle } from 'lucide-react';
import { PlayerWithPIV, TeamWithTIR } from '@shared/schema';
import { apiRequest } from '@/lib/queryClient';
import { usePIVData } from '@/hooks/usePIVData';
import ExpandableWidget from '../ExpandableWidget';

interface DeficiencyHeatmapProps {
  teamId?: string | null;
}

interface TeamDeficiency {
  metric: string;
  name: string;
  currentValue: number;
  benchmark: number;
  deficit: number;
  severity: 'critical' | 'high' | 'medium' | 'low';
  flag: string;
  priority: number;
}

interface DeficiencyAnalysis {
  deficiencies: TeamDeficiency[];
  topThreeDeficiencies: TeamDeficiency[];
  strengths: TeamDeficiency[];
}

export default function DeficiencyHeatmap({ teamId }: DeficiencyHeatmapProps) {
  const { data: allPlayers = [], isLoading: loadingPlayers } = usePIVData<PlayerWithPIV[]>({
    endpoint: '/api/enhanced/players',
    queryKeySuffix: 'deficiency-players',
    eventFilter: 'All Events'
  });

  const { data: teams = [] } = usePIVData<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'deficiency-teams',
    eventFilter: 'All Events'
  });

  console.log('[DeficiencyHeatmap] teamId prop:', teamId);
  console.log('[DeficiencyHeatmap] Teams loaded:', teams.length);
  if (teams.length > 0) {
    console.log('[DeficiencyHeatmap] Sample teams:', teams.slice(0, 3).map(t => ({ id: t.id, name: t.name })));
  }

  const selectedTeam = teamId 
    ? teams.find(t => t.id === teamId || t.name === teamId)
    : null;

  console.log('[DeficiencyHeatmap] Selected team:', selectedTeam ? { id: selectedTeam.id, name: selectedTeam.name } : 'NONE');
  console.log('[DeficiencyHeatmap] All players count:', allPlayers.length);
  if (allPlayers.length > 0) {
    console.log('[DeficiencyHeatmap] Sample player teams:', allPlayers.slice(0, 5).map(p => ({ name: p.name, team: p.team })));
  }

  const teamPlayers = selectedTeam
    ? allPlayers.filter(p => {
        const matches = p.team === selectedTeam.name;
        if (!matches && allPlayers.indexOf(p) < 3) {
          console.log('[DeficiencyHeatmap] No match:', { playerTeam: p.team, selectedTeamName: selectedTeam.name });
        }
        return matches;
      })
    : allPlayers;

  console.log('[DeficiencyHeatmap] Team players count:', teamPlayers.length);
  if (teamPlayers.length > 0) {
    console.log('[DeficiencyHeatmap] Sample team players:', teamPlayers.slice(0, 3).map(p => ({ name: p.name, team: p.team })));
  }

  const { data: deficiencyData, isLoading: loadingDeficiencies } = useQuery<DeficiencyAnalysis>({
    queryKey: ['/api/scout/analyze-deficiencies', teamId],
    queryFn: async () => {
      if (teamPlayers.length === 0) {
        return {
          deficiencies: [],
          topThreeDeficiencies: [],
          strengths: []
        };
      }
      
      const response = await fetch('/api/scout/analyze-deficiencies', {
        method: 'POST',
        body: JSON.stringify({ players: teamPlayers }),
        headers: { 'Content-Type': 'application/json' }
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch deficiency data');
      }
      
      return response.json();
    },
    enabled: teamPlayers.length > 0,
  });

  const isLoading = loadingPlayers || loadingDeficiencies;

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500/80';
      case 'high': return 'bg-orange-500/80';
      case 'medium': return 'bg-yellow-500/80';
      case 'low': return 'bg-blue-500/50';
      default: return 'bg-gray-500/50';
    }
  };

  const getSeverityBorder = (severity: string) => {
    switch (severity) {
      case 'critical': return 'border-red-500';
      case 'high': return 'border-orange-500';
      case 'medium': return 'border-yellow-500';
      case 'low': return 'border-blue-500';
      default: return 'border-gray-500';
    }
  };

  const allDeficiencies = deficiencyData?.deficiencies || [];
  const criticalCount = allDeficiencies.filter((d: TeamDeficiency) => d.severity === 'critical').length;
  const highCount = allDeficiencies.filter((d: TeamDeficiency) => d.severity === 'high').length;
  const mediumCount = allDeficiencies.filter((d: TeamDeficiency) => d.severity === 'medium').length;

  return (
    <ExpandableWidget title="Team Deficiency Analysis - Extended View">
      {isLoading ? (
        <Card data-testid="deficiency-heatmap">
          <CardHeader>
            <CardTitle>Team Deficiency Analysis</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </CardContent>
        </Card>
      ) : (
      <Card data-testid="deficiency-heatmap">
        <CardHeader>
          <CardTitle className="flex items-center">
            <AlertTriangle className="mr-2 h-5 w-5 text-orange-400" />
            Team Deficiency Analysis
          </CardTitle>
        <CardDescription>
          {criticalCount} critical, {highCount} high, {mediumCount} medium weaknesses detected
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-medium mb-3 text-muted-foreground uppercase tracking-wide">Top Priority Deficiencies</h4>
            <div className="space-y-2">
              {deficiencyData?.topThreeDeficiencies && deficiencyData.topThreeDeficiencies.length > 0 ? (
                deficiencyData.topThreeDeficiencies.map((def, idx) => (
                  <div 
                    key={idx}
                    className={`p-3 rounded-lg border-l-4 ${getSeverityBorder(def.severity)} bg-card/50`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-medium text-sm">{def.name}</span>
                      <span className={`px-2 py-0.5 rounded text-xs ${getSeverityColor(def.severity)}`}>
                        {def.severity}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground space-y-1">
                      <div className="flex justify-between">
                        <span>Current:</span>
                        <span className="font-medium">{def.currentValue.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Benchmark:</span>
                        <span className="font-medium">{def.benchmark.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Deficit:</span>
                        <span className="font-medium text-orange-400">{def.deficit.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <AlertTriangle className="h-12 w-12 mx-auto mb-2 opacity-30" />
                  <p>No significant deficiencies detected</p>
                </div>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-3 text-muted-foreground uppercase tracking-wide">All Deficiencies</h4>
            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
              {allDeficiencies.map((def, idx) => (
                <div 
                  key={idx} 
                  className={`p-2 rounded ${getSeverityColor(def.severity)} backdrop-blur-sm`}
                >
                  <div className="text-xs font-medium truncate" title={def.name}>{def.name}</div>
                  <div className="text-[10px] text-white/80 mt-1">
                    Deficit: {def.deficit.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/40">
            <span className="text-xs text-muted-foreground">Severity Legend:</span>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded bg-red-500/80"></div>
                <span className="text-red-400">Critical</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded bg-orange-500/80"></div>
                <span className="text-orange-400">High</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded bg-yellow-500/80"></div>
                <span className="text-yellow-400">Medium</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded bg-blue-500/50"></div>
                <span className="text-blue-300">Low</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
      )}
    </ExpandableWidget>
  );
}
