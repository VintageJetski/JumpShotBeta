import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, TrendingDown, Gem, AlertCircle } from 'lucide-react';
import { ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { calculatePlayerValuation } from '@/lib/playerValuation';
import ExpandableWidget from '../ExpandableWidget';

interface ValueGapAnalyzerProps {
  roleFilter?: string;
  limit?: number;
  disableExpand?: boolean;
}

interface PlayerData {
  id: string;
  name: string;
  team: string;
  tRole: string;
  ctRole: string;
  price: number;
  authenticPIV: number;
}

export default function ValueGapAnalyzer({ roleFilter = 'All Roles', limit = 15, disableExpand = false }: ValueGapAnalyzerProps) {
  const { data: players = [], isLoading } = useQuery<PlayerData[]>({
    queryKey: ['/api/enhanced/players']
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

  // Filter players with price and PIV data
  const playersWithData = players.filter(
    p => p.price && p.price > 0 && p.authenticPIV && p.authenticPIV > 0
  );

  if (playersWithData.length === 0) {
    return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gem className="h-5 w-5 text-green-500" />
            Value Gap Analyzer
          </CardTitle>
          <CardDescription>Market inefficiency detection</CardDescription>
        </CardHeader>
        <CardContent className="text-center p-6">
          <AlertCircle className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No player valuation data available</p>
        </CardContent>
      </Card>
    );
  }

  // Apply role filter
  const filteredPlayers = roleFilter === 'All Roles' 
    ? playersWithData
    : playersWithData.filter(p => p.tRole === roleFilter || p.ctRole === roleFilter);

  // Calculate valuations for all players
  const playersWithValuations = filteredPlayers.map(player => {
    const valuation = calculatePlayerValuation(
      player.price,
      player.authenticPIV,
      playersWithData
    );
    return {
      ...player,
      ...valuation
    };
  });

  // Sort by value rating (highest = most undervalued)
  const undervaluedPlayers = playersWithValuations
    .filter(p => p.valueRating >= 100) // Only show good value or better
    .sort((a, b) => b.valueRating - a.valueRating)
    .slice(0, limit);

  // Prepare scatter plot data
  const scatterData = playersWithValuations.map(p => ({
    name: p.name,
    piv: p.authenticPIV,
    price: p.price / 1000, // Convert to thousands for readability
    valueRating: p.valueRating,
    valueTier: p.valueTier
  }));

  // Color mapping
  const getColor = (tier: string) => {
    switch (tier) {
      case 'bargain': return '#22c55e'; // green
      case 'good_value': return '#3b82f6'; // blue
      case 'fair': return '#94a3b8'; // gray
      case 'expensive': return '#f97316'; // orange
      case 'overpriced': return '#ef4444'; // red
      default: return '#94a3b8';
    }
  };

  const widgetContent = (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden" data-testid="widget-value-gap-analyzer">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Gem className="h-5 w-5 text-green-500" />
          Value Gap Analyzer
        </CardTitle>
        <CardDescription>
          Identifying undervalued players (PIV vs Price)
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Scatter Plot */}
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
              <XAxis 
                type="number" 
                dataKey="piv" 
                name="PIV"
                stroke="#94a3b8"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                label={{ value: 'Player Impact Value', position: 'insideBottom', offset: -10, fill: '#94a3b8', fontSize: 11 }}
              />
              <YAxis 
                type="number" 
                dataKey="price" 
                name="Price"
                stroke="#94a3b8"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                label={{ value: 'Price ($K)', angle: -90, position: 'insideLeft', fill: '#94a3b8', fontSize: 11 }}
              />
              <ZAxis range={[60, 400]} />
              <Tooltip 
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-gray-900 border border-gray-700 p-2 rounded text-xs">
                        <div className="font-semibold">{data.name}</div>
                        <div>PIV: {data.piv.toFixed(2)}</div>
                        <div>Price: ${data.price}K</div>
                        <div className="text-green-400">Value: {data.valueRating.toFixed(0)}</div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Scatter data={scatterData} fill="#8884d8">
                {scatterData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={getColor(entry.valueTier)} />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>

        {/* Top Undervalued Players List */}
        <div className="mt-4 space-y-2 max-h-[200px] overflow-y-auto pr-2">
          <div className="flex items-center gap-2 mb-2">
            <TrendingDown className="h-4 w-4 text-green-500" />
            <span className="text-sm font-semibold">Top Undervalued Players</span>
          </div>
          {undervaluedPlayers.map((player, index) => (
            <div
              key={player.id}
              className="p-2 rounded-lg bg-slate-900/40 border border-green-500/20"
              data-testid={`undervalued-player-${player.name}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-green-400">#{index + 1}</span>
                  <div>
                    <div className="font-semibold text-sm">{player.name}</div>
                    <div className="text-xs text-muted-foreground">{player.team}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-green-400">
                    {player.valueRating === Infinity ? '∞' : player.valueRating.toFixed(0)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    PIV: {player.authenticPIV.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="mt-4 pt-4 border-t border-blue-800/20">
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <span className="text-muted-foreground">Bargain (120+)</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-blue-500" />
              <span className="text-muted-foreground">Good Value (100+)</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-gray-400" />
              <span className="text-muted-foreground">Fair (80-100)</span>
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
    <ExpandableWidget title="Value Gap Analyzer - Detailed View">
      {widgetContent}
    </ExpandableWidget>
  );
}
