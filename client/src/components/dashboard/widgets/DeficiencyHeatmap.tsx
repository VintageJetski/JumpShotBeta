import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, AlertTriangle } from 'lucide-react';
import { PlayerWithPIV } from '@shared/schema';
import { apiRequest } from '@/lib/queryClient';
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
  const { data: allPlayers = [], isLoading: loadingPlayers } = useQuery<PlayerWithPIV[]>({
    queryKey: ['/api/enhanced/players'],
  });

  const { data: teams = [] } = useQuery<any[]>({
    queryKey: ['/api/enhanced/teams'],
  });

  // Find team by ID or name
  const selectedTeam = teamId 
    ? teams.find(t => t.id === teamId || t.name === teamId)
    : null;

  const teamPlayers = selectedTeam
    ? allPlayers.filter(p => p.team === selectedTeam.name)
    : allPlayers;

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

  if (isLoading) {
    return (
      <Card data-testid="deficiency-heatmap-loading">
        <CardHeader>
          <CardTitle>Team Deficiency Analysis</CardTitle>
          <CardDescription>Analyzing team weaknesses</CardDescription>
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
          <CardTitle>Team Deficiency Analysis</CardTitle>
          <CardDescription>No team selected</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <p className="text-sm text-muted-foreground">Select a team to view deficiencies</p>
        </CardContent>
      </Card>
    );
  }

  const allDeficiencies = deficiencyData?.deficiencies || [];
  const criticalCount = allDeficiencies.filter((d: TeamDeficiency) => d.severity === 'critical').length;
  const highCount = allDeficiencies.filter((d: TeamDeficiency) => d.severity === 'high').length;
  const mediumCount = allDeficiencies.filter((d: TeamDeficiency) => d.severity === 'medium').length;

  return (
    <ExpandableWidget title="Team Deficiency Analysis - Extended View">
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
        {allDeficiencies.length === 0 ? (
          <div className="flex items-center justify-center h-32">
            <p className="text-sm text-green-400">No deficiencies detected - team exceeds all benchmarks!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {allDeficiencies.map((deficiency: TeamDeficiency, idx: number) => (
              <div 
                key={deficiency.metric}
                className={`p-3 rounded-lg border ${getSeverityBorder(deficiency.severity)} bg-slate-900/30`}
                data-testid={`deficiency-${deficiency.metric}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${getSeverityColor(deficiency.severity)}`}></div>
                    <span className="text-sm font-medium text-blue-100">{deficiency.name}</span>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded ${getSeverityColor(deficiency.severity)} text-white`}>
                    {deficiency.severity.toUpperCase()}
                  </span>
                </div>
                
                <div className="grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-blue-400">Current:</span>
                    <span className="ml-1 text-blue-100 font-medium">
                      {deficiency.currentValue.toFixed(1)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-blue-400">Benchmark:</span>
                    <span className="ml-1 text-blue-100 font-medium">
                      {deficiency.benchmark}%
                    </span>
                  </div>
                  <div>
                    <span className="text-blue-400">Deficit:</span>
                    <span className="ml-1 text-red-400 font-medium">
                      -{deficiency.deficit.toFixed(1)}%
                    </span>
                  </div>
                </div>
                
                <p className="text-xs text-blue-300 mt-2 italic">{deficiency.flag}</p>
              </div>
            ))}
          </div>
        )}
        
        <div className="mt-4 flex gap-4 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-red-500/80"></div>
            <span className="text-blue-300">Critical</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-orange-500/80"></div>
            <span className="text-blue-300">High</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-yellow-500/80"></div>
            <span className="text-blue-300">Medium</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-blue-500/50"></div>
            <span className="text-blue-300">Low</span>
          </div>
        </div>
      </CardContent>
    </Card>
    </ExpandableWidget>
  );
}
