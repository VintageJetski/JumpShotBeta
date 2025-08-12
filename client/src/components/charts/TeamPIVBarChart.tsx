import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { PlayerWithPIV, PlayerRole } from '@shared/schema';

interface TeamPIVBarChartProps {
  players: PlayerWithPIV[];
  showRoles?: boolean;
}

const ROLE_COLORS = {
  [PlayerRole.IGL]: '#a78bfa',     // purple-400
  [PlayerRole.AWP]: '#fbbf24',   // amber-400
  [PlayerRole.Spacetaker]: '#fb923c', // orange-400
  [PlayerRole.Lurker]: '#60a5fa',  // blue-400
  [PlayerRole.Anchor]: '#2dd4bf',  // teal-400
  [PlayerRole.Support]: '#22d3ee', // cyan-400
};

export default function TeamPIVBarChart({ players, showRoles = true }: TeamPIVBarChartProps) {
  // Sort players by average PIV (highest first)
  const sortedPlayers = [...players].sort((a, b) => b.piv - a.piv);
  
  // Prepare data for the chart - show T-side and CT-side PIV for each player
  const chartData = sortedPlayers.map(player => {
    // Use authentic side-specific PIV if available, otherwise fall back to role-based estimation
    const tSidePIV = player.tSidePIV ?? (player.piv * 0.52); // Slightly T-side favored for most roles
    const ctSidePIV = player.ctSidePIV ?? (player.piv * 0.48); // Slightly CT-side favored
    
    return {
      name: player.name,
      role: player.role,
      tSidePIV: tSidePIV,
      ctSidePIV: ctSidePIV,
      kd: player.kd,
    };
  });
  
  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 w-full">
        <ResponsiveContainer width="100%" height={400}>
          <BarChart
            data={chartData}
            margin={{
              top: 20,
              right: 30,
              left: 20,
              bottom: 60,
            }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" />
            <XAxis 
              dataKey="name" 
              tick={{ fill: '#9ca3af' }}
              angle={-45}
              textAnchor="end"
              height={60}
            />
            <YAxis 
              tick={{ fill: '#9ca3af' }}
              label={{ 
                value: 'Player Impact Value (PIV)', 
                angle: -90, 
                position: 'insideLeft',
                style: { fill: '#9ca3af' } 
              }}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: '#1f2937', 
                borderColor: '#374151',
                borderRadius: '0.5rem',
              }}
              formatter={(value, name) => {
                if (name === 'kd' || typeof value !== 'number') return [value, name];
                if (name === 'tSidePIV') return [value?.toFixed(2) || 'N/A', 'T-Side PIV'];
                if (name === 'ctSidePIV') return [value?.toFixed(2) || 'N/A', 'CT-Side PIV'];
                return [value.toFixed(2), name];
              }}
              labelFormatter={(label) => `Player: ${label}`}
            />
            <Legend verticalAlign="top" />
            
            {/* T-Side PIV Bar */}
            <Bar 
              dataKey="tSidePIV" 
              name="T-Side PIV"
              fill="#f59e0b" // Orange for T-side
              radius={[4, 4, 0, 0]}
            />
            
            {/* CT-Side PIV Bar */}
            <Bar 
              dataKey="ctSidePIV" 
              name="CT-Side PIV"
              fill="#3b82f6" // Blue for CT-side
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}