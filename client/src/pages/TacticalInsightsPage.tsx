import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Shield, Zap, Activity, Users, MapPin, Target, TrendingUp, Flame } from 'lucide-react';

import infernoRadarPath from '@assets/CS2_inferno_radar_1749672397531.webp';

import {
  Zone,
  transformCS2Coordinates,
  loadManualZones,
  zoneToCanvas,
  findPlayerZone,
} from '@shared/coordinateSystem';

interface XYZPlayerData {
  health: number;
  flash_duration: number;
  place?: string;
  armor: number;
  side: 't' | 'ct';
  pitch: number;
  X: number;
  yaw: number;
  Y: number;
  velocity_X: number;
  Z: number;
  velocity_Y: number;
  velocity_Z: number;
  tick: number;
  user_steamid: string;
  name: string;
  round_num: number;
}

interface PlayerData {
  id: string;
  name: string;
  team: string;
  role: string;
  piv: number;
}

interface TacticalInsight {
  type: 'engagement' | 'rotation' | 'utility' | 'positioning' | 'economic';
  description: string;
  confidence: number;
  impact: 'high' | 'medium' | 'low';
  recommendation?: string;
}

interface RoundStory {
  tSide: string[];
  ctSide: string[];
  primaryZone: string;
  intensity: number;
  activeZones: Array<{ name: string; activity: string }>;
}

function getSideSpecificRole(playerName: string, side: 't' | 'ct', rawRolesData: any[]): string {
  if (!Array.isArray(rawRolesData) || rawRolesData.length === 0) {
    return 'Support';
  }
  
  const playerRoleInfo = rawRolesData.find(r => r.playerName === playerName);
  
  if (!playerRoleInfo) {
    return 'Support';
  }
  
  const tacticalRole = side === 't' ? playerRoleInfo.tRole : playerRoleInfo.ctRole;
  
  if (playerRoleInfo.isIGL) {
    return `IGL + ${tacticalRole}`;
  }
  
  return tacticalRole;
}

function getPlayerZoneFromManual(x: number, y: number, zones: Zone[]): string {
  const zone = findPlayerZone(x, y, zones);
  return zone?.name || 'UNKNOWN';
}

function generateTacticalInsights(data: XYZPlayerData[], manualZones: Zone[]): TacticalInsight[] {
  const insights: TacticalInsight[] = [];
  
  if (data.length === 0) return insights;

  // Group data by player to count UNIQUE player events, not tick counts
  const playerData = new Map<string, XYZPlayerData[]>();
  data.forEach(d => {
    const key = d.user_steamid || d.name;
    if (!playerData.has(key)) playerData.set(key, []);
    playerData.get(key)!.push(d);
  });

  // Count UNIQUE deaths (players whose health went from >0 to 0)
  const deadPlayerNames = new Set<string>();
  const woundedPlayerNames = new Set<string>();
  
  playerData.forEach((ticks, playerKey) => {
    const sortedTicks = ticks.sort((a, b) => a.tick - b.tick);
    let wasAlive = true;
    let wasHealthy = true;
    
    for (const tick of sortedTicks) {
      if (wasAlive && tick.health <= 0) {
        deadPlayerNames.add(tick.name);
        wasAlive = false;
      }
      if (wasHealthy && tick.health > 0 && tick.health < 50) {
        woundedPlayerNames.add(tick.name);
        wasHealthy = false;
      }
    }
  });
  
  if (deadPlayerNames.size > 0 || woundedPlayerNames.size > 0) {
    insights.push({
      type: 'engagement',
      description: `Combat casualties: ${deadPlayerNames.size} players eliminated, ${woundedPlayerNames.size} wounded`,
      confidence: 0.98,
      impact: 'high',
      recommendation: deadPlayerNames.size > 2 ? 'Critical player disadvantage - consider saving weapons' : 'Manageable casualties - maintain aggression'
    });
  }
  
  // Count UNIQUE flashed players
  const flashedPlayerNames = new Set<string>();
  playerData.forEach((ticks, playerKey) => {
    if (ticks.some(t => t.flash_duration > 0)) {
      flashedPlayerNames.add(ticks[0].name);
    }
  });
  
  if (flashedPlayerNames.size > 0) {
    const flashTicks = data.filter(d => d.flash_duration > 0);
    const avgFlash = flashTicks.length > 0 ? flashTicks.reduce((sum, p) => sum + p.flash_duration, 0) / flashTicks.length : 0;
    insights.push({
      type: 'utility',
      description: `Flash warfare: ${flashedPlayerNames.size} players affected, ${avgFlash.toFixed(1)}s avg duration`,
      confidence: 0.90,
      impact: 'high',
      recommendation: avgFlash > 2.5 ? 'Excellent flash usage - capitalize on blind enemies' : 'Quick flash recovery detected'
    });
  }
  
  // Count UNIQUE rotating players (velocity > 150 at any point)
  const rotatingPlayerNames = new Set<string>();
  playerData.forEach((ticks, playerKey) => {
    if (ticks.some(t => Math.sqrt(t.velocity_X ** 2 + t.velocity_Y ** 2) > 150)) {
      rotatingPlayerNames.add(ticks[0].name);
    }
  });
  
  if (rotatingPlayerNames.size > 2) {
    insights.push({
      type: 'rotation',
      description: `High mobility detected: ${rotatingPlayerNames.size} players in active rotation`,
      confidence: 0.82,
      impact: 'medium',
      recommendation: 'Expect aggressive site executes or rapid rotations'
    });
  }

  // Entry efficiency - count UNIQUE T players pushing through choke points
  const entryPlayerNames = new Set<string>();
  const chokePointPushes = new Set<string>();
  
  playerData.forEach((ticks, playerKey) => {
    const tTicks = ticks.filter(t => t.side === 't' && (t.velocity_X !== 0 || t.velocity_Y !== 0));
    if (tTicks.length > 0) {
      entryPlayerNames.add(tTicks[0].name);
      const zones = tTicks.map(t => getPlayerZoneFromManual(t.X, t.Y, manualZones));
      if (zones.some(z => ['BANANA', 'APARTMENTS', 'MIDDLE', 'T_RAMP'].includes(z))) {
        chokePointPushes.add(tTicks[0].name);
      }
    }
  });
  
  if (entryPlayerNames.size > 0) {
    const entryEfficiency = chokePointPushes.size / entryPlayerNames.size;
    insights.push({
      type: 'engagement',
      description: `Entry fraggers targeting key choke points: ${(entryEfficiency * 100).toFixed(1)}% efficiency`,
      confidence: 0.82,
      impact: 'high',
      recommendation: entryEfficiency > 0.4 ? 
        'Strong entry coordination through primary choke points' : 
        'Focus T-side entries through Banana, Apartments, and Mid control'
    });
  }

  // Support utility - count UNIQUE players using utility in strategic zones
  const utilityPlayerNames = new Set<string>();
  const strategicUtilityPlayers = new Set<string>();
  
  playerData.forEach((ticks, playerKey) => {
    const utilityTicks = ticks.filter(t => t.flash_duration > 0);
    if (utilityTicks.length > 0) {
      utilityPlayerNames.add(utilityTicks[0].name);
      const zones = utilityTicks.map(t => getPlayerZoneFromManual(t.X, t.Y, manualZones));
      if (zones.some(z => ['ARCH', 'SPEEDWAY', 'LIBRARY', 'BANANA', 'APARTMENTS'].includes(z))) {
        strategicUtilityPlayers.add(utilityTicks[0].name);
      }
    }
  });
  
  if (utilityPlayerNames.size > 0) {
    const supportEfficiency = strategicUtilityPlayers.size / utilityPlayerNames.size;
    insights.push({
      type: 'utility',
      description: `Support utility deployed in strategic positions: ${(supportEfficiency * 100).toFixed(1)}%`,
      confidence: 0.75,
      impact: 'medium',
      recommendation: 'Support players should focus utility usage around connector areas and site approaches'
    });
  }

  // Lurker detection - UNIQUE T players with low average velocity
  const lurkerPlayerNames = new Set<string>();
  playerData.forEach((ticks, playerKey) => {
    const tTicks = ticks.filter(t => t.side === 't');
    if (tTicks.length > 0) {
      const avgVelocity = tTicks.reduce((sum, t) => sum + Math.sqrt(t.velocity_X ** 2 + t.velocity_Y ** 2), 0) / tTicks.length;
      if (avgVelocity < 50) {
        lurkerPlayerNames.add(tTicks[0].name);
      }
    }
  });
  
  if (lurkerPlayerNames.size > 0) {
    insights.push({
      type: 'positioning',
      description: `Lurker positioning detected: ${lurkerPlayerNames.size} players with minimal movement`,
      confidence: 0.70,
      impact: 'medium',
      recommendation: 'Lurkers maintaining good positional discipline for late-round impact'
    });
  }

  // Zone analysis - use unique player presence per zone
  const zonePresence = new Map<string, { t: Set<string>; ct: Set<string> }>();
  data.forEach(point => {
    const zone = getPlayerZoneFromManual(point.X, point.Y, manualZones);
    if (zone !== 'UNKNOWN') {
      if (!zonePresence.has(zone)) {
        zonePresence.set(zone, { t: new Set(), ct: new Set() });
      }
      const presence = zonePresence.get(zone)!;
      const playerKey = point.user_steamid || point.name;
      if (point.side === 't') presence.t.add(playerKey);
      else presence.ct.add(playerKey);
    }
  });

  const topZone = Array.from(zonePresence.entries())
    .sort((a, b) => (b[1].t.size + b[1].ct.size) - (a[1].t.size + a[1].ct.size))[0];
  
  if (topZone) {
    const tactical = topZone[1].t.size > topZone[1].ct.size ? 'T-sided' : 'CT-sided';
    insights.push({
      type: 'positioning',
      description: `${tactical} tactical focus in ${topZone[0].replace('_', ' ')}`,
      confidence: 0.85,
      impact: 'high',
      recommendation: `IGL should adapt strategy based on ${tactical} dominance patterns`
    });
  }

  // Anchor efficiency - UNIQUE CT players holding sites
  const anchorPlayerNames = new Set<string>();
  const siteAnchorPlayers = new Set<string>();
  
  playerData.forEach((ticks, playerKey) => {
    const ctTicks = ticks.filter(t => t.side === 'ct');
    if (ctTicks.length > 0) {
      const avgVelocity = ctTicks.reduce((sum, t) => sum + Math.sqrt(t.velocity_X ** 2 + t.velocity_Y ** 2), 0) / ctTicks.length;
      if (avgVelocity < 30) {
        anchorPlayerNames.add(ctTicks[0].name);
        const zones = ctTicks.map(t => getPlayerZoneFromManual(t.X, t.Y, manualZones));
        if (zones.some(z => ['A_SITE', 'B_SITE'].includes(z))) {
          siteAnchorPlayers.add(ctTicks[0].name);
        }
      }
    }
  });
  
  if (anchorPlayerNames.size > 0) {
    const anchorEfficiency = siteAnchorPlayers.size / anchorPlayerNames.size;
    insights.push({
      type: 'positioning',
      description: `Site anchoring efficiency: ${(anchorEfficiency * 100).toFixed(1)}% on bomb sites`,
      confidence: 0.83,
      impact: 'high',
      recommendation: anchorEfficiency > 0.5 ? 
        'Strong site anchoring maintaining defensive control' : 
        'Anchor players should prioritize direct site positions over rotational areas'
    });
  }
  
  return insights;
}

function generateRoundStory(data: XYZPlayerData[], manualZones: Zone[]): RoundStory {
  const zoneOccupancy = new Map<string, { t: number; ct: number }>();
  
  data.forEach(point => {
    const zone = getPlayerZoneFromManual(point.X, point.Y, manualZones);
    if (zone !== 'UNKNOWN') {
      if (!zoneOccupancy.has(zone)) {
        zoneOccupancy.set(zone, { t: 0, ct: 0 });
      }
      const occ = zoneOccupancy.get(zone)!;
      if (point.side === 't') occ.t++;
      else occ.ct++;
    }
  });

  const sortedZones = Array.from(zoneOccupancy.entries())
    .sort((a, b) => (b[1].t + b[1].ct) - (a[1].t + a[1].ct));

  const primaryZone = sortedZones[0]?.[0] || 'UNKNOWN';
  const primaryData = sortedZones[0]?.[1] || { t: 0, ct: 0 };
  const totalPresence = primaryData.t + primaryData.ct;
  const intensity = Math.min(100, (totalPresence / data.length) * 100);

  const activeZones = sortedZones.slice(0, 8).map(([zone, occ]) => {
    let activity = 'Info gathering';
    if (occ.t > 5 && occ.ct > 5) activity = 'Active combat';
    else if (occ.t > occ.ct * 2) activity = 'T control';
    else if (occ.ct > occ.t * 2) activity = 'CT control';
    else if (occ.t > 3 || occ.ct > 3) activity = 'Rotation prep';
    else activity = 'Anchor position';
    
    return { name: zone, activity };
  });

  const tSideStory: string[] = ['Setup'];
  const ctSideStory: string[] = ['Defense'];

  const tZones = sortedZones.filter(([_, occ]) => occ.t > occ.ct).map(([z]) => z);
  const ctZones = sortedZones.filter(([_, occ]) => occ.ct > occ.t).map(([z]) => z);

  if (tZones.includes('BANANA') || tZones.includes('T_RAMP')) {
    tSideStory.push(tZones.includes('BANANA') ? 'BANANA' : 'T_RAMP');
    tSideStory.push('Execute');
  }
  if (ctZones.includes('A_SITE') || ctZones.includes('B_SITE')) {
    ctSideStory.push('Rotate');
    ctSideStory.push('Setup');
  }

  return {
    tSide: tSideStory,
    ctSide: ctSideStory,
    primaryZone,
    intensity,
    activeZones
  };
}

export default function TacticalInsightsPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const { data: xyzData = [] } = useQuery<XYZPlayerData[]>({
    queryKey: ['/api/xyz/raw'],
    refetchInterval: (query) => {
      // Refetch every 3 seconds while data is empty (server may still be loading)
      // Stop refetching after data loads or if there's an error
      if (query.state.error || query.state.fetchFailureCount > 5) return false;
      return query.state.data && query.state.data.length > 0 ? false : 3000;
    },
    retry: 3, // Limit retries on error
  });

  const { data: playersData = [] } = useQuery<PlayerData[]>({
    queryKey: ['/api/players'],
  });

  const { data: rawRolesData = [] } = useQuery<any[]>({
    queryKey: ['/api/raw/roles'],
  });

  const [selectedRound, setSelectedRound] = useState('round_4');
  const [selectedTeam, setSelectedTeam] = useState('all');
  const [currentTick, setCurrentTick] = useState(0);
  const [showZones, setShowZones] = useState(true);

  const manualZones = useMemo(() => {
    return loadManualZones();
  }, []);

  const filteredData = useMemo(() => {
    let data = xyzData;
    
    if (selectedRound !== 'all') {
      const roundNum = parseInt(selectedRound.split('_')[1]);
      data = data.filter(d => d.round_num === roundNum);
    }
    
    if (selectedTeam !== 'all') {
      data = data.filter(d => d.side === selectedTeam);
    }
    
    return data;
  }, [xyzData, selectedRound, selectedTeam]);

  const uniqueTicks = useMemo(() => {
    const tickSet = new Set(filteredData.map(d => d.tick));
    const ticks = Array.from(tickSet).sort((a, b) => a - b);
    return ticks;
  }, [filteredData]);

  const currentTickData = useMemo(() => {
    if (uniqueTicks.length === 0) return [];
    const targetTick = uniqueTicks[currentTick] || uniqueTicks[0];
    return filteredData.filter(d => d.tick === targetTick);
  }, [filteredData, currentTick, uniqueTicks]);

  const tacticalInsights = useMemo(() => {
    return generateTacticalInsights(filteredData, manualZones);
  }, [filteredData, manualZones]);

  const roundStory = useMemo(() => {
    return generateRoundStory(filteredData, manualZones);
  }, [filteredData, manualZones]);

  const zoneControlData = useMemo(() => {
    const zoneControl = new Map<string, {t: number, ct: number}>();
    
    currentTickData.forEach(point => {
      const zone = getPlayerZoneFromManual(point.X, point.Y, manualZones);
      if (zone !== 'UNKNOWN') {
        if (!zoneControl.has(zone)) {
          zoneControl.set(zone, { t: 0, ct: 0 });
        }
        const control = zoneControl.get(zone)!;
        if (point.side === 't') control.t++;
        else control.ct++;
      }
    });
    
    return zoneControl;
  }, [currentTickData, manualZones]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      
      if (showZones && manualZones.length > 0) {
        manualZones.forEach(zone => {
          const canvasRect = zoneToCanvas(zone, canvas.width, canvas.height);

          ctx.fillStyle = `rgba(255, 255, 255, ${zone.strategicValue * 0.1})`;
          ctx.fillRect(canvasRect.x, canvasRect.y, canvasRect.width, canvasRect.height);

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(canvasRect.x, canvasRect.y, canvasRect.width, canvasRect.height);
          ctx.setLineDash([]);

          ctx.fillStyle = '#ffffff';
          ctx.font = '10px Arial';
          ctx.textAlign = 'left';
          ctx.fillText(zone.name, canvasRect.x + 2, canvasRect.y + 12);
        });
      }
      
      currentTickData.forEach(point => {
        const pos = transformCS2Coordinates(point.X, point.Y);
        const x = (pos.x / 100) * canvas.width;
        const y = (pos.y / 100) * canvas.height;

        const radius = 8;

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = point.side === 't' ? '#dc2626' : '#2563eb';
        ctx.globalAlpha = 0.8;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px Arial';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 3;
        
        const sideSpecificRole = getSideSpecificRole(point.name, point.side, rawRolesData);
        const roleText = `${point.name} (${sideSpecificRole})`;
        ctx.strokeText(roleText, x, y - radius - 8);
        ctx.fillText(roleText, x, y - radius - 8);

        ctx.fillStyle = point.health > 50 ? '#10b981' : point.health > 25 ? '#f59e0b' : '#ef4444';
        ctx.fillRect(x - 10, y + radius + 2, 20, 4);
        const healthWidth = 20 * (point.health / 100);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(x - 10, y + radius + 2, healthWidth, 4);
      });
    };
    img.src = infernoRadarPath;
  }, [currentTickData, manualZones, showZones, rawRolesData]);

  const getInsightIcon = (type: string) => {
    switch (type) {
      case 'positioning': return <MapPin className="h-4 w-4 text-blue-500" />;
      case 'engagement': return <Target className="h-4 w-4 text-red-500" />;
      case 'utility': return <Zap className="h-4 w-4 text-yellow-500" />;
      case 'rotation': return <Activity className="h-4 w-4 text-green-500" />;
      case 'economic': return <TrendingUp className="h-4 w-4 text-purple-500" />;
      default: return <Shield className="h-4 w-4" />;
    }
  };

  const getActivityColor = (activity: string) => {
    if (activity === 'Active combat') return 'text-red-500';
    if (activity === 'T control') return 'text-orange-500';
    if (activity === 'CT control') return 'text-blue-500';
    if (activity === 'Rotation prep') return 'text-yellow-500';
    if (activity === 'Anchor position') return 'text-purple-500';
    return 'text-green-500';
  };

  const getActivityIcon = (activity: string) => {
    if (activity === 'Active combat') return <Flame className="h-3 w-3" />;
    if (activity === 'Rotation prep') return <Zap className="h-3 w-3" />;
    if (activity === 'Anchor position') return <Shield className="h-3 w-3" />;
    return <MapPin className="h-3 w-3" />;
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
          Tactical Insights
        </h1>
        <p className="text-muted-foreground">
          AI-driven tactical analysis from 2D replay with core CS2 game understanding
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tacticalInsights.map((insight, index) => (
          <Card key={index} className="p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex items-center gap-2">
                {getInsightIcon(insight.type)}
                <Badge 
                  variant={insight.impact === 'high' ? 'destructive' : insight.impact === 'medium' ? 'default' : 'secondary'}
                  className="text-xs"
                >
                  {insight.type.toUpperCase()}
                </Badge>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs text-muted-foreground">
                  {(insight.confidence * 100).toFixed(0)}% confidence
                </span>
                <Badge variant="outline" className="text-xs">
                  {insight.impact} impact
                </Badge>
              </div>
            </div>
            <h4 className="font-medium text-sm">{insight.description}</h4>
          </Card>
        ))}
        
        {tacticalInsights.length === 0 && (
          <div className="col-span-2 text-center text-muted-foreground py-8">
            Processing tactical patterns from {filteredData.length.toLocaleString()} position records...
          </div>
        )}
      </div>

      {roundStory.primaryZone !== 'UNKNOWN' && (
        <Card className="border-orange-500/50 bg-gradient-to-r from-orange-950/20 to-transparent">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-orange-400">
              <Flame className="h-5 w-5" />
              {roundStory.primaryZone.replace('_', ' ')} EXECUTE DETECTED
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="bg-cyan-950/50 text-cyan-400 border-cyan-500">
                TIMELINE
              </Badge>
              <span className="text-sm">
                Mid Round: Heavy engagement at {roundStory.primaryZone.replace('_', ' ')} with {roundStory.activeZones.length} support zones active
              </span>
            </div>
            
            <div className="flex flex-wrap gap-2">
              {roundStory.activeZones.slice(0, 3).map((zone, i) => (
                <Badge key={i} variant="secondary" className="text-xs">
                  {zone.activity === 'T control' ? 'T' : zone.activity === 'CT control' ? 'CT' : ''} {zone.activity.toLowerCase()} at {zone.name}
                </Badge>
              ))}
            </div>

            <div className="border-t border-border/50 pt-3">
              <div className="text-xs text-muted-foreground mb-2">ROUND STORY:</div>
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-red-400 font-medium">T SIDE:</span>
                  {roundStory.tSide.map((step, i) => (
                    <span key={i} className="flex items-center gap-1">
                      {i > 0 && <span className="text-muted-foreground">→</span>}
                      <Badge variant={step === roundStory.primaryZone ? 'default' : 'outline'} className="text-xs">
                        {step}
                      </Badge>
                    </span>
                  ))}
                </div>
                <span className="text-muted-foreground">vs</span>
                <div className="flex items-center gap-2">
                  {roundStory.ctSide.map((step, i) => (
                    <span key={i} className="flex items-center gap-1">
                      {i > 0 && <span className="text-muted-foreground">→</span>}
                      <Badge variant="outline" className="text-xs border-blue-500/50 text-blue-400">
                        {step}
                      </Badge>
                    </span>
                  ))}
                  <span className="text-blue-400 font-medium">:CT SIDE</span>
                </div>
              </div>
            </div>

            <div className="text-sm">
              Primary engagement at {roundStory.primaryZone.replace('_', ' ')} ({roundStory.intensity.toFixed(1)}% intensity) with support positioning across other zones
            </div>

            <div className="flex flex-wrap gap-3">
              {roundStory.activeZones.map((zone, i) => (
                <div key={i} className={`flex items-center gap-1 text-xs ${getActivityColor(zone.activity)}`}>
                  {getActivityIcon(zone.activity)}
                  <span className="font-medium">{zone.name}</span>
                  <span className="text-muted-foreground">({zone.activity})</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="p-4">
        <h4 className="font-medium text-sm mb-3 flex items-center gap-2">
          <Users className="h-4 w-4" />
          Role-Based Performance Summary
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="text-center">
            <div className="font-medium text-blue-500">AWPers</div>
            <div className="text-muted-foreground">Long-range positioning</div>
          </div>
          <div className="text-center">
            <div className="font-medium text-red-500">Entry Fraggers</div>
            <div className="text-muted-foreground">Choke point control</div>
          </div>
          <div className="text-center">
            <div className="font-medium text-green-500">Support Players</div>
            <div className="text-muted-foreground">Utility deployment</div>
          </div>
          <div className="text-center">
            <div className="font-medium text-purple-500">Anchors</div>
            <div className="text-muted-foreground">Site defense</div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Analysis Controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Round</label>
                <Select value={selectedRound} onValueChange={setSelectedRound}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="round_4">Round 4</SelectItem>
                    <SelectItem value="all">All Rounds</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Team</label>
                <Select value={selectedTeam} onValueChange={setSelectedTeam}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Both Teams</SelectItem>
                    <SelectItem value="t">Terrorist</SelectItem>
                    <SelectItem value="ct">Counter-Terrorist</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center space-x-2">
                <input 
                  type="checkbox" 
                  id="showZones" 
                  checked={showZones}
                  onChange={(e) => setShowZones(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <label htmlFor="showZones" className="text-sm font-medium">
                  Show Manual Zones
                </label>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Timeline</label>
                <Slider
                  value={[currentTick]}
                  onValueChange={([value]) => setCurrentTick(value)}
                  min={0}
                  max={Math.max(0, uniqueTicks.length - 1)}
                  step={1}
                  className="w-full"
                />
                <div className="text-xs text-muted-foreground mt-1">
                  Tick: {uniqueTicks[currentTick] || 0}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                Zone Control
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Array.from(zoneControlData.entries())
                  .sort((a, b) => (b[1].t + b[1].ct) - (a[1].t + a[1].ct))
                  .slice(0, 5)
                  .map(([zoneName, control]) => (
                    <div key={zoneName} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">{zoneName}</span>
                        <div className="flex gap-1">
                          <Badge variant="destructive" className="text-xs px-1 py-0">
                            T:{control.t}
                          </Badge>
                          <Badge variant="default" className="text-xs px-1 py-0">
                            CT:{control.ct}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                {zoneControlData.size === 0 && (
                  <div className="text-xs text-muted-foreground">
                    No zone data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="w-4 h-4" />
                Strategic Metrics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span>Data Points:</span>
                  <Badge variant="secondary">
                    {filteredData.length.toLocaleString()}
                  </Badge>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Active Zones:</span>
                  <Badge variant="default">
                    {zoneControlData.size}
                  </Badge>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Insights Generated:</span>
                  <Badge variant="outline">
                    {tacticalInsights.length}
                  </Badge>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Avg Health:</span>
                  <Badge variant="outline">
                    {currentTickData.length > 0 ? 
                      Math.round(currentTickData.reduce((sum, p) => sum + p.health, 0) / currentTickData.length) : 0}%
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="w-5 h-5" />
                Tactical Analysis Map
              </CardTitle>
              <CardDescription>
                Zone-based tactical positioning with role identification
              </CardDescription>
            </CardHeader>
            <CardContent>
              <canvas
                ref={canvasRef}
                width={800}
                height={600}
                className="w-full border rounded-lg bg-gray-900"
                style={{ maxWidth: '100%', height: 'auto' }}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
