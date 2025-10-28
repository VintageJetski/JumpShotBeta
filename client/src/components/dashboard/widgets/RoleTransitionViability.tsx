import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Shuffle, AlertCircle, CheckCircle } from 'lucide-react';
import ExpandableWidget from '../ExpandableWidget';

interface RoleTransitionViabilityProps {
  playerId?: string | null;
  disableExpand?: boolean;
}

interface RoleTransition {
  playerId: string;
  playerName: string;
  team: string;
  currentRole: string;
  currentPIV: number;
  viableTransitions: Array<{
    targetRole: string;
    viabilityScore: number; // 0-100: likelihood of successful transition
    skillOverlap: number; // Percentage of transferable skills
    projectedPIV: number; // Expected PIV in new role
    difficulty: 'easy' | 'moderate' | 'hard';
    recommendation: string;
  }>;
}

export default function RoleTransitionViability({ playerId = null, disableExpand = false }: RoleTransitionViabilityProps) {
  const { data: transitionData = [], isLoading } = useQuery<RoleTransition[]>({
    queryKey: ['/api/dashboard/role-transitions', playerId],
    queryFn: async () => {
      const url = playerId 
        ? `/api/dashboard/role-transitions?playerId=${playerId}`
        : '/api/dashboard/role-transitions';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch role transitions');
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

  if (transitionData.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shuffle className="h-5 w-5 text-cyan-500" />
            Role Transition Viability
          </CardTitle>
          <CardDescription>Roster flexibility analysis</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No transition analysis available</p>
        </CardContent>
      </Card>
    );
  }

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'easy': return { bg: 'bg-green-500/20', text: 'text-green-400', border: 'border-green-500/30' };
      case 'moderate': return { bg: 'bg-yellow-500/20', text: 'text-yellow-400', border: 'border-yellow-500/30' };
      case 'hard': return { bg: 'bg-red-500/20', text: 'text-red-400', border: 'border-red-500/30' };
      default: return { bg: 'bg-gray-500/20', text: 'text-gray-400', border: 'border-gray-500/30' };
    }
  };

  // Calculate overall roster flexibility score
  const flexibilityScore = transitionData.reduce((acc, player) => {
    const viableCount = player.viableTransitions.filter(t => t.viabilityScore >= 60).length;
    return acc + viableCount;
  }, 0) / transitionData.length;

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-role-transition">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Shuffle className="h-5 w-5 text-cyan-500" />
          Role Transition Viability
        </CardTitle>
        <CardDescription>
          Multi-role capability & roster flexibility
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Roster Flexibility Score */}
        <div className="mb-4 p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-cyan-400" />
              <span className="font-semibold">Roster Flexibility</span>
            </div>
            <div className="text-2xl font-bold text-cyan-400">
              {flexibilityScore.toFixed(1)}
            </div>
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Avg viable transitions per player
          </div>
        </div>

        {/* Player Transition Cards */}
        <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
          {transitionData.map((player) => (
            <div
              key={player.playerId}
              className="p-3 rounded-lg bg-slate-900/40 border border-cyan-500/20"
              data-testid={`transition-player-${player.playerName}`}
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="font-semibold">{player.playerName}</div>
                  <div className="text-xs text-muted-foreground">
                    {player.team} • Current: {player.currentRole} • PIV: {player.currentPIV.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Viable Transitions */}
              <div className="space-y-2">
                {player.viableTransitions
                  .filter(t => t.viabilityScore >= 50) // Only show viable options
                  .sort((a, b) => b.viabilityScore - a.viabilityScore)
                  .slice(0, 3) // Top 3 transitions
                  .map((transition, idx) => {
                    const colors = getDifficultyColor(transition.difficulty);
                    const pivChange = transition.projectedPIV - player.currentPIV;
                    const pivChangePercent = (pivChange / player.currentPIV) * 100;

                    return (
                      <div
                        key={transition.targetRole}
                        className={`p-2 rounded border ${colors.border} ${colors.bg}`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <Shuffle className="h-3 w-3" />
                            <span className="text-sm font-medium">
                              → {transition.targetRole}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs px-2 py-0.5 rounded ${colors.text} bg-black/20`}>
                              {transition.difficulty.toUpperCase()}
                            </span>
                            <span className="text-sm font-bold text-cyan-400">
                              {transition.viabilityScore}%
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs mt-2">
                          <div>
                            <div className="text-muted-foreground">Overlap</div>
                            <div className="font-medium">{transition.skillOverlap}%</div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Proj. PIV</div>
                            <div className="font-medium">{transition.projectedPIV.toFixed(2)}</div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Change</div>
                            <div className={`font-medium ${pivChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                              {pivChange >= 0 ? '+' : ''}{pivChangePercent.toFixed(0)}%
                            </div>
                          </div>
                        </div>

                        <div className="text-xs text-muted-foreground mt-2 italic">
                          {transition.recommendation}
                        </div>
                      </div>
                    );
                  })}
                
                {player.viableTransitions.filter(t => t.viabilityScore >= 50).length === 0 && (
                  <div className="text-xs text-muted-foreground italic">
                    Highly specialized - no viable transitions
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Difficulty Legend */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-green-500" />
              <span className="text-muted-foreground">Easy (&lt;3mo)</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-yellow-500" />
              <span className="text-muted-foreground">Moderate (3-6mo)</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-red-500" />
              <span className="text-muted-foreground">Hard (6mo+)</span>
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
    <ExpandableWidget title="Role Transition Viability - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
