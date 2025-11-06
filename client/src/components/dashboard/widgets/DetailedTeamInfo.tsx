import React, { useEffect, useState } from 'react';
import { TeamWithTIR, PlayerWithPIV } from '@shared/schema';
import { usePIVPlayers } from '@/hooks/usePIVPlayers';
import { usePIVData } from '@/hooks/usePIVData';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Users, Trophy, Shield, Crosshair, Activity, Bomb, Star, HelpCircle } from 'lucide-react';
import { TeamCombobox } from '@/components/ui/team-combobox';
import ExpandableWidget from '../ExpandableWidget';

interface DetailedTeamInfoProps {
  teamId?: string;
}

const DetailedTeamInfo: React.FC<DetailedTeamInfoProps> = ({ teamId }) => {
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(teamId || null);
  
  useEffect(() => {
    setSelectedTeamId(teamId || null);
  }, [teamId]);
  
  const { data: teams = [], isLoading: isLoadingTeams } = usePIVData<TeamWithTIR[]>({
    endpoint: '/api/enhanced/teams',
    queryKeySuffix: 'detailed-team-info',
    eventFilter: 'All Events'
  });
  
  const { data: players = [], isLoading: isLoadingPlayers } = usePIVPlayers();

  const isLoading = isLoadingTeams || isLoadingPlayers;

  const team = selectedTeamId 
    ? teams.find(t => t.id === selectedTeamId || t.name === selectedTeamId) 
    : null;

  const teamPlayers = team ? players.filter(p => p.team === team.name).sort((a, b) => b.piv - a.piv) : [];

  const getRoleIcon = (roleType: string) => {
    switch (roleType.toUpperCase()) {
      case 'AWP':
        return <Crosshair className="h-5 w-5 text-amber-500" />;
      case 'IGL':
        return <Bomb className="h-5 w-5 text-red-500" />;
      case 'SUPPORT':
        return <Shield className="h-5 w-5 text-blue-500" />;
      case 'LURKER':
        return <Activity className="h-5 w-5 text-purple-500" />;
      case 'SPACETAKER':
        return <Trophy className="h-5 w-5 text-green-500" />;
      case 'ANCHOR':
        return <Shield className="h-5 w-5 text-blue-500" />;
      case 'ROTATOR':
        return <Activity className="h-5 w-5 text-indigo-500" />;
      default:
        return <HelpCircle className="h-5 w-5 text-gray-500" />;
    }
  };

  const getRoleColorClass = (roleType: string) => {
    switch (roleType.toUpperCase()) {
      case 'AWP':
        return 'text-amber-500';
      case 'IGL':
        return 'text-red-500';
      case 'SUPPORT':
        return 'text-blue-500';
      case 'LURKER':
        return 'text-purple-500';
      case 'SPACETAKER':
        return 'text-green-500';
      case 'ANCHOR':
        return 'text-blue-500';
      case 'ROTATOR':
        return 'text-indigo-500';
      default:
        return 'text-gray-500';
    }
  };

  return (
    <ExpandableWidget title="Detailed Team Information - Extended View">
      {isLoading ? (
        <div className="flex justify-center items-center p-6">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      ) : !team ? (
        <Card className="w-full h-full flex flex-col items-center justify-center p-6">
          <Users className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
          <p className="text-muted-foreground mb-6">Select a team to view detailed information</p>
          
          <div className="w-full max-w-xs">
            <TeamCombobox
              teams={teams}
              selectedTeamId={null}
              onSelect={(value) => setSelectedTeamId(value)}
              placeholder="Search for a team..."
            />
          </div>
        </Card>
      ) : (
    <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex justify-between items-center">
          <CardTitle className="text-md truncate max-w-[65%]">{team.name}</CardTitle>
          <div className="px-2 py-0.5 rounded-full bg-blue-500/10">
            <span className="text-xs text-blue-500 font-medium">{team.tir.toFixed(2)} TIR</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Roster Size</span>
            <span className="font-medium">{teamPlayers.length} players</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Avg PIV</span>
            <span className="font-medium text-blue-500">
              {(teamPlayers.reduce((sum, p) => sum + p.piv, 0) / teamPlayers.length || 0).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Total Value</span>
            <span className="font-medium">${(teamPlayers.reduce((sum, p) => sum + (p.price || 0), 0) / 1000).toFixed(1)}k</span>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-medium mb-2 text-muted-foreground uppercase tracking-wide">Roster</h4>
          <div className="space-y-1 max-h-[240px] overflow-y-auto pr-1">
            {teamPlayers.map((player, index) => (
              <div 
                key={player.id} 
                className="flex justify-between items-center py-1.5 border-b border-border/40 last:border-0"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="w-5 h-5 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-500 text-[10px] font-medium flex-shrink-0">
                    {index + 1}
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`flex-shrink-0 ${getRoleColorClass(player.tRole || player.ctRole || '')}`}>
                      {getRoleIcon(player.tRole || player.ctRole || '')}
                    </span>
                    <span className="font-medium truncate text-sm">{player.name}</span>
                    {player.isIGL && (
                      <Star className="h-3 w-3 text-amber-500 flex-shrink-0" title="IGL" />
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-0.5 ml-2 flex-shrink-0">
                  <span className="font-medium whitespace-nowrap text-sm">{player.piv.toFixed(2)}</span>
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">K/D: {player.kd.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
      )}
    </ExpandableWidget>
  );
};

export default DetailedTeamInfo;
