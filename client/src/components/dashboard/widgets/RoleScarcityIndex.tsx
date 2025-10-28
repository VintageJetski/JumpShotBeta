import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Users, AlertCircle, TrendingUp } from 'lucide-react';
import ExpandableWidget from '../ExpandableWidget';

interface RoleScarcityIndexProps {
  disableExpand?: boolean;
}

interface RoleScarcityData {
  role: string;
  count: number;
  avgPIV: number;
  avgPrice: number;
  topPIV: number;
  scarcityScore: number; // Composite metric: higher = more scarce/valuable
  tier: 'abundant' | 'balanced' | 'scarce' | 'rare';
}

export default function RoleScarcityIndex({ disableExpand = false }: RoleScarcityIndexProps) {
  const { data: scarcityData = [], isLoading } = useQuery<RoleScarcityData[]>({
    queryKey: ['/api/dashboard/role-scarcity']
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

  if (scarcityData.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-purple-500" />
            Role Scarcity Index
          </CardTitle>
          <CardDescription>Talent market analysis</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No role scarcity data available</p>
        </CardContent>
      </Card>
    );
  }

  // Get color based on scarcity tier
  const getTierColor = (tier: string) => {
    switch (tier) {
      case 'rare': return { bg: 'bg-red-500/20', text: 'text-red-400', border: 'border-red-500/30' };
      case 'scarce': return { bg: 'bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-500/30' };
      case 'balanced': return { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' };
      case 'abundant': return { bg: 'bg-green-500/20', text: 'text-green-400', border: 'border-green-500/30' };
      default: return { bg: 'bg-gray-500/20', text: 'text-gray-400', border: 'border-gray-500/30' };
    }
  };

  // Sort by scarcity score descending
  const sortedData = [...scarcityData].sort((a, b) => b.scarcityScore - a.scarcityScore);

  // Widget content (used for both normal and expanded view)
  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-role-scarcity-index">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Users className="h-5 w-5 text-purple-500" />
          Role Scarcity Index
        </CardTitle>
        <CardDescription>
          Talent desert identification & market analysis
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Heatmap-style role grid */}
        <div className="space-y-2">
          {(() => {
            // Calculate min/max once for all roles (performance optimization)
            const minScore = Math.min(...sortedData.map(r => r.scarcityScore));
            const maxScore = Math.max(...sortedData.map(r => r.scarcityScore));
            const scoreRange = maxScore - minScore;
            
            return sortedData.map((role) => {
              const colors = getTierColor(role.tier);
              
              // Calculate abundance bar width (inverse of scarcity - normalized to dataset range)
              // Invert: higher scarcity score = lower abundance bar width
              const abundanceWidth = scoreRange > 0 
                ? ((maxScore - role.scarcityScore) / scoreRange) * 100 
                : 50;
            
            return (
              <div
                key={role.role}
                className={`p-3 rounded-lg border ${colors.border} ${colors.bg}`}
                data-testid={`role-scarcity-${role.role}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{role.role}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${colors.text} bg-black/20`}>
                      {role.tier.toUpperCase()}
                    </span>
                  </div>
                  <div className={`text-sm font-bold ${colors.text} flex items-center gap-1`} title="Scarcity Score (0-100): Higher = More Scarce">
                    <span className="text-xs text-muted-foreground">Score:</span>
                    {role.scarcityScore.toFixed(0)}
                  </div>
                </div>

                {/* Supply/Abundance bar (inverse of scarcity - full bar = abundant, small bar = rare) */}
                <div className="w-full bg-black/20 rounded-full h-2 mb-2" title="Supply Level: Full bar = Abundant, Empty bar = Rare">
                  <div
                    className={`h-2 rounded-full transition-all ${colors.text.replace('text-', 'bg-')}`}
                    style={{ width: `${abundanceWidth}%` }}
                  />
                </div>

                {/* Stats grid */}
                <div className="grid grid-cols-4 gap-2 text-xs">
                  <div>
                    <div className="text-muted-foreground">Players</div>
                    <div className="font-medium">{role.count}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Avg PIV</div>
                    <div className="font-medium">{role.avgPIV.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Top PIV</div>
                    <div className="font-medium">{role.topPIV.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Avg Price</div>
                    <div className="font-medium">
                      {role.avgPrice >= 1000000 
                        ? `$${(role.avgPrice / 1000000).toFixed(1)}M`
                        : `$${(role.avgPrice / 1000).toFixed(0)}K`}
                    </div>
                  </div>
                </div>
              </div>
            );
            });
          })()}
        </div>

        {/* Market Insights */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="h-4 w-4 text-purple-400" />
            <span className="text-sm font-semibold">Market Insights</span>
          </div>
          <div className="text-xs text-muted-foreground space-y-1">
            <div>
              <span className="text-red-400 font-medium">Rare/Scarce:</span> High-demand roles, premium pricing
            </div>
            <div>
              <span className="text-blue-400 font-medium">Balanced:</span> Adequate supply, fair market
            </div>
            <div>
              <span className="text-green-400 font-medium">Abundant:</span> Oversupplied, potential bargains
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
    <ExpandableWidget title="Role Scarcity Index - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
