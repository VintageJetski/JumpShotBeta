import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Users, DollarSign, TrendingUp, Target, Zap } from 'lucide-react';
import { PlayerWithPIV, TeamWithTIR } from '@shared/schema';

interface ROIData {
  playerId: string;
  playerName: string;
  team: string;
  piv: number;
  price: number;
  roiScore: number;
  efficiencyRating: number;
}

interface MomentumData {
  team: string;
  currentTIR: number;
  momentumDirection: 'up' | 'down' | 'stable';
  momentumStrength: number;
}

interface ConsistencyData {
  players: Array<{
    playerId: string;
    playerName: string;
    consistencyScore: number;
    riskCategory: 'low' | 'medium' | 'high';
  }>;
}

export default function QuickStatsBar() {
  const { data: players = [], isLoading: loadingPlayers } = useQuery<PlayerWithPIV[]>({
    queryKey: ['/api/enhanced/players'],
  });

  const { data: teams = [], isLoading: loadingTeams } = useQuery<TeamWithTIR[]>({
    queryKey: ['/api/enhanced/teams'],
  });

  // Fetch Block 1 analytics data
  const { data: roiData = [] } = useQuery<ROIData[]>({
    queryKey: ['/api/dashboard/roster-roi'],
  });

  const { data: momentumData = [] } = useQuery<MomentumData[]>({
    queryKey: ['/api/dashboard/momentum'],
  });

  const { data: consistencyData } = useQuery<ConsistencyData>({
    queryKey: ['/api/dashboard/consistency'],
  });

  // Calculate stats
  const totalPlayers = players.length;
  const totalTeams = teams.length;
  
  // Portfolio value (sum of all player prices)
  const portfolioValue = roiData.length > 0
    ? roiData.reduce((sum, p) => sum + (p.price || 0), 0)
    : 0;

  // Best ROI player
  const bestROI = roiData.length > 0
    ? roiData.reduce((max, p) => {
        if (max.roiScore === Infinity && p.roiScore === Infinity) return max;
        if (max.roiScore === Infinity) return max;
        if (p.roiScore === Infinity) return p;
        return (p.roiScore || 0) > (max.roiScore || 0) ? p : max;
      }, roiData[0])
    : null;

  // Team with highest momentum
  const topMomentum = momentumData.length > 0
    ? momentumData.reduce((max, t) => (t.momentumStrength || 0) > (max.momentumStrength || 0) ? t : max, momentumData[0])
    : null;

  // Most consistent player
  const mostConsistent = (consistencyData?.players && consistencyData.players.length > 0)
    ? consistencyData.players.reduce((max, p) => (p.consistencyScore || 0) > (max.consistencyScore || 0) ? p : max, consistencyData.players[0])
    : null;

  // Average TIR
  const avgTIR = teams.length > 0
    ? (teams.reduce((sum, t) => sum + (t.tir || 0), 0) / teams.length).toFixed(2)
    : '0.00';

  const isLoading = loadingPlayers || loadingTeams;

  const stats = [
    {
      icon: Users,
      label: 'Managed Assets',
      value: isLoading ? '...' : `${totalPlayers} Players / ${totalTeams} Teams`,
      color: 'text-blue-400',
      bgColor: 'bg-blue-500/10',
    },
    {
      icon: DollarSign,
      label: 'Portfolio Value',
      value: isLoading ? '...' : portfolioValue > 0 ? `$${(portfolioValue / 1000000).toFixed(1)}M` : 'N/A',
      color: 'text-green-400',
      bgColor: 'bg-green-500/10',
    },
    {
      icon: TrendingUp,
      label: 'Best ROI Player',
      value: isLoading ? '...' : bestROI ? `${bestROI.playerName} (${bestROI.roiScore === Infinity ? '∞' : bestROI.roiScore.toFixed(0)})` : 'N/A',
      color: 'text-yellow-400',
      bgColor: 'bg-yellow-500/10',
    },
    {
      icon: Zap,
      label: 'Top Momentum',
      value: isLoading ? '...' : topMomentum ? `${topMomentum.team} (${topMomentum.momentumDirection === 'up' ? '↗' : topMomentum.momentumDirection === 'down' ? '↘' : '→'})` : 'N/A',
      color: 'text-purple-400',
      bgColor: 'bg-purple-500/10',
    },
    {
      icon: Target,
      label: 'Most Consistent',
      value: isLoading ? '...' : mostConsistent ? `${mostConsistent.playerName} (${mostConsistent.consistencyScore.toFixed(0)}%)` : 'N/A',
      color: 'text-cyan-400',
      bgColor: 'bg-cyan-500/10',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
      {stats.map((stat, index) => (
        <Card 
          key={index}
          className="p-4 border-blue-800/30 bg-slate-900/40 hover:bg-slate-900/60 transition-colors"
          data-testid={`quick-stat-${stat.label.toLowerCase().replace(/\s+/g, '-')}`}
        >
          <div className="flex items-start space-x-3">
            <div className={`p-2 rounded-lg ${stat.bgColor}`}>
              <stat.icon className={`h-5 w-5 ${stat.color}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-blue-300/70 font-medium mb-1">
                {stat.label}
              </p>
              <p className={`text-sm font-bold ${stat.color} truncate`}>
                {stat.value}
              </p>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
