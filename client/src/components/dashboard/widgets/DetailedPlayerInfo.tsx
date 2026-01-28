import React from 'react';
import { useCoreData } from '@/contexts/CoreDataContext';
import { PlayerWithPIV } from '@shared/schema';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, User, Activity, Crosshair, Bomb, Shield } from 'lucide-react';
import ExpandableWidget from '../ExpandableWidget';

interface DetailedPlayerInfoProps {
  playerId?: string;
}

const DetailedPlayerInfo: React.FC<DetailedPlayerInfoProps> = ({ playerId }) => {
  const { players: playersData, isPlayersLoading } = useCoreData();
  const players = playersData || [];
  const isLoading = isPlayersLoading;

  // Determine which icon to use based on the player's role
  const getRoleIcon = (role: string) => {
    switch (role.toUpperCase()) {
      case 'AWP':
        return <Crosshair className="h-5 w-5 text-amber-500" />;
      case 'IGL':
        return <Bomb className="h-5 w-5 text-red-500" />;
      case 'SUPPORT':
        return <Shield className="h-5 w-5 text-blue-500" />;
      default:
        return <Activity className="h-5 w-5 text-green-500" />;
    }
  };

  return (
    <ExpandableWidget title="Detailed Player Information - Extended View">
      {isLoading ? (
        <div className="flex justify-center items-center p-6">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      ) : !playerId || !players.find(p => p.id === playerId) ? (
        <Card className="w-full h-full flex items-center justify-center">
          <CardContent className="text-center p-6">
            <User className="h-12 w-12 text-blue-500/30 mx-auto mb-4" />
            <p className="text-muted-foreground">Select a player to view detailed information</p>
          </CardContent>
        </Card>
      ) : (() => {
        const player = players.find(p => p.id === playerId)!;
        return (
      <Card className="w-full h-full bg-card/60 backdrop-blur-sm overflow-hidden">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-md truncate max-w-[60%]">{player.name}</CardTitle>
        <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 text-xs">
          {getRoleIcon(player.tRole || player.ctRole || "")}
          <span className="truncate max-w-[70px]">{player.tRole || player.ctRole || "N/A"}</span>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-muted-foreground">Team</span>
            <span className="font-medium">{player.team}</span>
          </div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-muted-foreground">PIV Rating</span>
            <span className="font-medium text-blue-500">{player.piv.toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-muted-foreground">K/D Ratio</span>
            <span className="font-medium">{player.kd.toFixed(2)}</span>
          </div>
        </div>
        
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-medium mb-2">Role Breakdown</h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-card/50 rounded-md p-2">
                <div className="text-xs text-muted-foreground">T Side</div>
                <div className="flex items-center gap-1.5 mt-1">
                  {getRoleIcon(player.tRole || "")}
                  <span className="font-medium truncate">{player.tRole || "N/A"}</span>
                </div>
                <div className="text-sm mt-1">{(player as any).tSidePIV?.toFixed(2) || "N/A"} PIV</div>
              </div>
              <div className="bg-card/50 rounded-md p-2">
                <div className="text-xs text-muted-foreground">CT Side</div>
                <div className="flex items-center gap-1.5 mt-1">
                  {getRoleIcon(player.ctRole || "")}
                  <span className="font-medium truncate">{player.ctRole || "N/A"}</span>
                </div>
                <div className="text-sm mt-1">{(player as any).ctSidePIV?.toFixed(2) || "N/A"} PIV</div>
              </div>
            </div>
          </div>
          
          <div>
            <h4 className="text-sm font-medium mb-2">Key Metrics</h4>
            <div className="space-y-2">
              {player.metrics?.topMetrics?.[player.tRole || player.ctRole || '']?.map((metric, index) => (
                <div key={index} className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground max-w-[65%] truncate" title={metric.metricName}>
                    {metric.metricName}
                  </span>
                  <span className="text-sm font-medium">
                    {typeof metric.value === 'number' && !isNaN(metric.value) 
                      ? metric.value.toFixed(2)
                      : metric.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
          
          {player.isIGL && (
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-md p-2">
              <div className="flex items-center gap-2">
                <Bomb className="h-4 w-4 text-amber-500" />
                <span className="text-sm font-medium text-amber-500">In-Game Leader</span>
              </div>
              <p className="text-xs mt-1">This player is the team's strategist and shot-caller.</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
        );
      })()}
    </ExpandableWidget>
  );
};

export default DetailedPlayerInfo;