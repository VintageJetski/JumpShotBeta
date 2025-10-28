import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, TrendingUp, TrendingDown } from 'lucide-react';
import { PlayerWithPIV } from '@shared/schema';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import ExpandableWidget from '../ExpandableWidget';

interface SidePerformanceSplitProps {
  playerIds?: string[] | null;
  limit?: number;
}

export default function SidePerformanceSplit({ playerIds, limit = 5 }: SidePerformanceSplitProps) {
  const { data: allPlayers = [], isLoading } = useQuery<PlayerWithPIV[]>({
    queryKey: ['/api/enhanced/players'],
  });

  const selectedPlayers = playerIds && playerIds.length > 0
    ? allPlayers.filter(p => playerIds.includes(p.id))
    : allPlayers.slice(0, limit);

  const chartData = selectedPlayers.map(player => ({
    name: player.name,
    'T-Side PIV': player.tSidePIV || 0,
    'CT-Side PIV': player.ctSidePIV || 0,
    role: player.tRole || 'Unknown',
    playerId: player.id,
  }));

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 border border-blue-800/50 p-3 rounded-lg shadow-lg">
          <p className="text-sm font-medium text-blue-100 mb-2">{data.name}</p>
          <p className="text-xs text-blue-300 mb-1">Role: {data.role}</p>
          <div className="space-y-1">
            {payload.map((entry: any, index: number) => (
              <p key={index} className="text-xs" style={{ color: entry.color }}>
                {entry.name}: {entry.value.toFixed(3)}
              </p>
            ))}
          </div>
          <p className="text-xs text-blue-400 mt-2 pt-2 border-t border-blue-800/30">
            Difference: {Math.abs(data['T-Side PIV'] - data['CT-Side PIV']).toFixed(3)}
            {data['T-Side PIV'] > data['CT-Side PIV'] ? ' (T-favored)' : ' (CT-favored)'}
          </p>
        </div>
      );
    }
    return null;
  };

  if (isLoading) {
    return (
      <Card data-testid="side-performance-split-loading">
        <CardHeader>
          <CardTitle>Side Performance Split</CardTitle>
          <CardDescription>T-side vs CT-side PIV comparison</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </CardContent>
      </Card>
    );
  }

  if (selectedPlayers.length === 0) {
    return (
      <Card data-testid="side-performance-split-empty">
        <CardHeader>
          <CardTitle>Side Performance Split</CardTitle>
          <CardDescription>No players available</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <p className="text-sm text-muted-foreground">Select players to compare</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <ExpandableWidget title="Side Performance Split - Extended View">
      <Card data-testid="side-performance-split">
        <CardHeader>
          <CardTitle className="flex items-center">
            <TrendingUp className="mr-2 h-5 w-5 text-blue-400" />
            Side Performance Split
          </CardTitle>
        <CardDescription>
          Comparing T-side vs CT-side PIV for {selectedPlayers.length} player{selectedPlayers.length !== 1 ? 's' : ''}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart 
            data={chartData} 
            margin={{ top: 20, right: 30, left: 20, bottom: 60 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#1e3a8a" opacity={0.3} />
            <XAxis 
              dataKey="name" 
              stroke="#93c5fd" 
              tick={{ fill: '#93c5fd', fontSize: 12 }}
              angle={-45}
              textAnchor="end"
              height={80}
            />
            <YAxis 
              stroke="#93c5fd" 
              tick={{ fill: '#93c5fd', fontSize: 12 }}
              label={{ value: 'PIV Score', angle: -90, position: 'insideLeft', fill: '#93c5fd' }}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend 
              wrapperStyle={{ paddingTop: '20px' }}
              iconType="rect"
            />
            <Bar dataKey="T-Side PIV" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            <Bar dataKey="CT-Side PIV" fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>

        <div className="mt-6 space-y-2">
          <p className="text-xs font-medium text-blue-300">Side Tendencies:</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {chartData.map((player) => {
              const tSide = player['T-Side PIV'];
              const ctSide = player['CT-Side PIV'];
              const diff = tSide - ctSide;
              const isTFavored = diff > 0.05;
              const isCTFavored = diff < -0.05;
              
              return (
                <div 
                  key={player.playerId} 
                  className="flex items-center justify-between p-2 bg-slate-900/40 rounded border border-blue-800/20"
                  data-testid={`side-tendency-${player.name}`}
                >
                  <span className="text-xs text-blue-200">{player.name}</span>
                  <div className="flex items-center gap-2">
                    {isTFavored && (
                      <>
                        <TrendingUp className="h-3 w-3 text-blue-400" />
                        <span className="text-xs text-blue-400">T-favored (+{diff.toFixed(2)})</span>
                      </>
                    )}
                    {isCTFavored && (
                      <>
                        <TrendingDown className="h-3 w-3 text-green-400" />
                        <span className="text-xs text-green-400">CT-favored ({diff.toFixed(2)})</span>
                      </>
                    )}
                    {!isTFavored && !isCTFavored && (
                      <span className="text-xs text-gray-400">Balanced ({diff.toFixed(2)})</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
    </ExpandableWidget>
  );
}
