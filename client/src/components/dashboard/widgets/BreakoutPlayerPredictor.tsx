import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, TrendingUp, AlertCircle, Sparkles } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import ExpandableWidget from '../ExpandableWidget';

interface BreakoutPlayerPredictorProps {
  limit?: number;
  disableExpand?: boolean;
}

interface BreakoutPlayer {
  id: string;
  name: string;
  team: string;
  role: string;
  currentPIV: number;
  price: number;
  breakoutScore: number; // Composite: PIV growth + consistency improvement + underpriced
  potentialPIV: number; // Projected PIV
  growthRate: number; // Percentage improvement trend
  investmentRating: 'hot' | 'emerging' | 'watchlist';
}

export default function BreakoutPlayerPredictor({ limit = 10, disableExpand = false }: BreakoutPlayerPredictorProps) {
  const { data: breakoutPlayers = [], isLoading } = useQuery<BreakoutPlayer[]>({
    queryKey: ['/api/dashboard/breakout-players']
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

  if (breakoutPlayers.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-yellow-500" />
            Breakout Player Predictor
          </CardTitle>
          <CardDescription>Emerging talent identification</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No breakout candidates available</p>
        </CardContent>
      </Card>
    );
  }

  // Sort by breakout score and limit
  const topBreakouts = [...breakoutPlayers]
    .sort((a, b) => b.breakoutScore - a.breakoutScore)
    .slice(0, limit);

  const getRatingColor = (rating: string) => {
    switch (rating) {
      case 'hot': return { bg: 'bg-red-500/20', text: 'text-red-400', border: 'border-red-500/30', icon: '🔥' };
      case 'emerging': return { bg: 'bg-yellow-500/20', text: 'text-yellow-400', border: 'border-yellow-500/30', icon: '⭐' };
      case 'watchlist': return { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30', icon: '👀' };
      default: return { bg: 'bg-gray-500/20', text: 'text-gray-400', border: 'border-gray-500/30', icon: '📊' };
    }
  };

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-breakout-predictor">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Sparkles className="h-5 w-5 text-yellow-500" />
          Breakout Player Predictor
        </CardTitle>
        <CardDescription>
          Tomorrow's superstars at today's prices
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Breakout Candidates List */}
        <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
          {topBreakouts.map((player, index) => {
            const colors = getRatingColor(player.investmentRating);
            const growthPercent = player.growthRate * 100;
            const potentialGain = ((player.potentialPIV - player.currentPIV) / player.currentPIV) * 100;

            return (
              <div
                key={player.id}
                className={`p-3 rounded-lg border ${colors.border} ${colors.bg}`}
                data-testid={`breakout-player-${player.name}`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{colors.icon}</span>
                    <div>
                      <div className="font-semibold">{player.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {player.team} • {player.role}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-sm font-bold ${colors.text}`}>
                      {player.breakoutScore.toFixed(0)}
                    </div>
                    <div className="text-xs text-muted-foreground">Score</div>
                  </div>
                </div>

                {/* Growth Trajectory Mini-Chart */}
                <div className="h-[60px] my-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={[
                        { period: 0, piv: player.currentPIV * 0.85 },
                        { period: 1, piv: player.currentPIV * 0.92 },
                        { period: 2, piv: player.currentPIV },
                        { period: 3, piv: player.potentialPIV }
                      ]}
                      margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                    >
                      <XAxis dataKey="period" hide />
                      <YAxis hide domain={['dataMin - 0.2', 'dataMax + 0.2']} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const value = payload[0].value;
                            return (
                              <div className="bg-gray-900 border border-gray-700 p-1 rounded text-xs">
                                PIV: {typeof value === 'number' ? value.toFixed(2) : value}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="piv"
                        stroke={colors.text.replace('text-', '#')}
                        strokeWidth={2}
                        dot={false}
                      />
                      <ReferenceLine x={2} stroke="#64748b" strokeDasharray="3 3" label={{ value: 'Now', fontSize: 10, fill: '#64748b' }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-muted-foreground">Current PIV</div>
                    <div className="font-medium">{player.currentPIV.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Potential</div>
                    <div className={`font-medium ${colors.text}`}>
                      {player.potentialPIV.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Upside</div>
                    <div className={`font-medium ${colors.text}`}>
                      +{potentialGain.toFixed(0)}%
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Investment Tiers Legend */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="h-4 w-4 text-yellow-400" />
            <span className="text-sm font-semibold">Investment Tiers</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="flex items-center gap-1">
              <span>🔥</span>
              <span className="text-red-400">Hot</span>
            </div>
            <div className="flex items-center gap-1">
              <span>⭐</span>
              <span className="text-yellow-400">Emerging</span>
            </div>
            <div className="flex items-center gap-1">
              <span>👀</span>
              <span className="text-blue-400">Watchlist</span>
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
    <ExpandableWidget title="Breakout Player Predictor - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
