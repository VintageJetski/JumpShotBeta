import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, TrendingUp, TrendingDown } from 'lucide-react';
import { PlayerWithPIV } from '@shared/schema';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import ExpandableWidget from '../ExpandableWidget';
import { usePIVData } from '@/hooks/usePIVData';

interface SidePerformanceSplitProps {
  playerIds?: string[] | null;
  limit?: number;
}

export default function SidePerformanceSplit({ playerIds, limit = 5 }: SidePerformanceSplitProps) {
  const { data: allPlayers = [], isLoading } = usePIVData<PlayerWithPIV[]>({
    endpoint: '/api/enhanced/players',
    queryKeySuffix: 'side-split',
    eventFilter: 'All Events'
  });

  console.log('[SidePerformanceSplit] Component props:', { playerIds, limit });
  console.log('[SidePerformanceSplit] All players loaded:', allPlayers.length);
  if (allPlayers.length > 0) {
    console.log('[SidePerformanceSplit] Sample player IDs:', allPlayers.slice(0, 3).map(p => ({ id: p.id, name: p.name })));
  }
  if (playerIds && playerIds.length > 0) {
    console.log('[SidePerformanceSplit] Config playerIds:', playerIds);
  }

  const selectedPlayers = playerIds && playerIds.length > 0
    ? allPlayers.filter(p => {
        const matches = playerIds.includes(p.id);
        if (!matches && allPlayers.indexOf(p) < 3 && playerIds.length > 0) {
          console.log('[SidePerformanceSplit] No match for player:', { playerId: p.id, playerName: p.name, configIds: playerIds });
        }
        return matches;
      })
    : allPlayers.slice(0, limit);

  console.log('[SidePerformanceSplit] Selected players count:', selectedPlayers.length);
  if (selectedPlayers.length > 0) {
    console.log('[SidePerformanceSplit] Selected players:', selectedPlayers.map(p => ({ id: p.id, name: p.name })));
  }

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

  return (
    <ExpandableWidget title="Side Performance Split - Extended View">
      {isLoading ? (
        <Card data-testid="side-performance-split-loading">
          <CardHeader>
            <CardTitle>Side Performance Split</CardTitle>
            <CardDescription>T-side vs CT-side PIV comparison</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          </CardContent>
        </Card>
      ) : selectedPlayers.length === 0 ? (
        <Card data-testid="side-performance-split-empty">
          <CardHeader>
            <CardTitle>Side Performance Split</CardTitle>
            <CardDescription>No players available</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center h-64">
            <p className="text-sm text-muted-foreground">Select players to compare</p>
          </CardContent>
        </Card>
      ) : (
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
              label={{ value: 'PIV', angle: -90, position: 'insideLeft', fill: '#93c5fd' }}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend 
              wrapperStyle={{ paddingTop: '20px' }}
              iconType="square"
            />
            <Bar dataKey="T-Side PIV" fill="#ef4444" radius={[8, 8, 0, 0]} />
            <Bar dataKey="CT-Side PIV" fill="#3b82f6" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>

        <div className="mt-6 grid grid-cols-3 gap-4">
          <div className="text-center">
            <p className="text-xs text-muted-foreground mb-1">Avg T-Side PIV</p>
            <p className="text-lg font-medium text-red-400">
              {(chartData.reduce((sum, p) => sum + p['T-Side PIV'], 0) / chartData.length).toFixed(3)}
            </p>
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground mb-1">Avg CT-Side PIV</p>
            <p className="text-lg font-medium text-blue-400">
              {(chartData.reduce((sum, p) => sum + p['CT-Side PIV'], 0) / chartData.length).toFixed(3)}
            </p>
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground mb-1">Avg Difference</p>
            <p className="text-lg font-medium">
              {(chartData.reduce((sum, p) => sum + Math.abs(p['T-Side PIV'] - p['CT-Side PIV']), 0) / chartData.length).toFixed(3)}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {chartData.map((player, idx) => {
            const isTFavored = player['T-Side PIV'] > player['CT-Side PIV'];
            const difference = Math.abs(player['T-Side PIV'] - player['CT-Side PIV']);
            return (
              <div key={idx} className="flex justify-between items-center py-2 border-b border-border/40 last:border-0">
                <span className="text-sm font-medium truncate max-w-[40%]">{player.name}</span>
                <div className="flex items-center gap-2">
                  {isTFavored ? (
                    <TrendingUp className="h-4 w-4 text-red-400" />
                  ) : (
                    <TrendingDown className="h-4 w-4 text-blue-400" />
                  )}
                  <span className="text-xs text-muted-foreground">
                    {isTFavored ? 'T-favored' : 'CT-favored'} by {difference.toFixed(3)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
      )}
    </ExpandableWidget>
  );
}
