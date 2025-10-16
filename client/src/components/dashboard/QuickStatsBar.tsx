import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Users, Trophy, TrendingUp, Shield, AlertTriangle } from 'lucide-react';
import { PlayerWithPIV, TeamWithTIR } from '@shared/schema';

export default function QuickStatsBar() {
  const { data: players = [], isLoading: loadingPlayers } = useQuery<PlayerWithPIV[]>({
    queryKey: ['/api/enhanced/players'],
  });

  const { data: teams = [], isLoading: loadingTeams } = useQuery<TeamWithTIR[]>({
    queryKey: ['/api/enhanced/teams'],
  });

  // Calculate stats
  const totalPlayers = players.length;
  const totalTeams = teams.length;
  
  const avgPIV = players.length > 0 
    ? (players.reduce((sum, p) => sum + (p.piv || 0), 0) / players.length).toFixed(2)
    : '0.00';

  const highestTIRTeam = teams.length > 0
    ? teams.reduce((max, team) => (team.tir || 0) > (max.tir || 0) ? team : max, teams[0])
    : null;

  // Most improved player (highest PIV for now - you could add historical tracking later)
  const topPlayer = players.length > 0
    ? players.reduce((max, player) => (player.piv || 0) > (max.piv || 0) ? player : max, players[0])
    : null;

  // Count players with deficiencies (PIV below 1.0 as a simple metric)
  const playersWithIssues = players.filter(p => (p.piv || 0) < 1.0).length;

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
      icon: TrendingUp,
      label: 'Average PIV',
      value: isLoading ? '...' : avgPIV,
      color: 'text-green-400',
      bgColor: 'bg-green-500/10',
    },
    {
      icon: Trophy,
      label: 'Highest TIR Team',
      value: isLoading ? '...' : highestTIRTeam ? `${highestTIRTeam.name} (${highestTIRTeam.tir?.toFixed(2)})` : 'N/A',
      color: 'text-yellow-400',
      bgColor: 'bg-yellow-500/10',
    },
    {
      icon: Shield,
      label: 'Top Performer',
      value: isLoading ? '...' : topPlayer ? `${topPlayer.name} (${topPlayer.piv?.toFixed(2)})` : 'N/A',
      color: 'text-purple-400',
      bgColor: 'bg-purple-500/10',
    },
    {
      icon: AlertTriangle,
      label: 'Below Baseline',
      value: isLoading ? '...' : `${playersWithIssues} Players`,
      color: 'text-red-400',
      bgColor: 'bg-red-500/10',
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
