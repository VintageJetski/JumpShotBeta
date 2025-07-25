import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Shield, Zap, Activity, Users, MapPin } from 'lucide-react';

// Import map assets
import infernoRadarPath from '@assets/CS2_inferno_radar_1749672397531.webp';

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

// Zone interface matching our manual zone mapping system
interface Zone {
  name: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  strategicValue: number;
}

// CS2 coordinate transformation (using same system as Territory Control)
const CS2_MAP_BOUNDS = {
  minX: -2100, maxX: 2850,
  minY: -1250, maxY: 3600
};

function transformCS2Coordinates(x: number, y: number): { x: number, y: number } {
  const mapX = ((x - CS2_MAP_BOUNDS.minX) / (CS2_MAP_BOUNDS.maxX - CS2_MAP_BOUNDS.minX)) * 100;
  const mapY = ((y - CS2_MAP_BOUNDS.minY) / (CS2_MAP_BOUNDS.maxY - CS2_MAP_BOUNDS.minY)) * 100;
  
  return { 
    x: Math.max(0, Math.min(100, mapX)), 
    y: Math.max(0, Math.min(100, 100 - mapY))
  };
}

// Load manual zones from localStorage (same key as Territory Control)
function loadManualZones(): Zone[] {
  try {
    const stored = localStorage.getItem('infernoZoneMapping');
    if (stored) {
      const zonesObject = JSON.parse(stored);
      // Convert from Territory Control format to Zone format
      const zones: Zone[] = [];
      Object.entries(zonesObject).forEach(([name, rect]: [string, any]) => {
        // Convert canvas coordinates to CS2 coordinates for zone detection
        const minX = ((rect.x / 800) * 100 - 8) / 84 * (2850 - (-2100)) + (-2100);
        const maxX = (((rect.x + rect.w) / 800) * 100 - 8) / 84 * (2850 - (-2100)) + (-2100);
        const minY = (((100 - (rect.y / 600) * 100) - 8) / 84) * (3600 - (-1250)) + (-1250);
        const maxY = (((100 - ((rect.y + rect.h) / 600) * 100) - 8) / 84) * (3600 - (-1250)) + (-1250);
        
        zones.push({
          name,
          minX: Math.min(minX, maxX),
          maxX: Math.max(minX, maxX),
          minY: Math.min(minY, maxY),
          maxY: Math.max(minY, maxY),
          strategicValue: getStrategicValue(name)
        });
      });
      console.log('✅ LOADED MANUAL ZONES:', zones.length, 'zones');
      return zones;
    }
  } catch (error) {
    console.warn('Failed to load manual zones from localStorage:', error);
  }
  return [];
}

// Assign strategic values based on zone names
function getStrategicValue(zoneName: string): number {
  const name = zoneName.toLowerCase();
  // Major chokepoints = 95%
  if (name.includes('banana') || name.includes('apartments') || name.includes('middle')) return 0.95;
  // Bomb sites = 70%  
  if (name.includes('site') || name.includes('a_') || name.includes('b_')) return 0.70;
  // Key angles = 70%
  if (name.includes('long') || name.includes('short') || name.includes('pit')) return 0.70;
  // Support positions = 60%
  if (name.includes('boiler') || name.includes('graveyard') || name.includes('speedway')) return 0.60;
  // Spawns = 0% (no tactical value mid-round)
  if (name.includes('spawn')) return 0.00;
  // Default medium value
  return 0.50;
}

// Check if a point is within a zone
function isPointInZone(x: number, y: number, zone: Zone): boolean {
  return x >= zone.minX && x <= zone.maxX && y >= zone.minY && y <= zone.maxY;
}

// Find which zone a player is in
function findPlayerZone(x: number, y: number, zones: Zone[]): Zone | null {
  return zones.find(zone => isPointInZone(x, y, zone)) || null;
}

// Get side-specific role based on current team
function getSideSpecificRole(playerName: string, side: 't' | 'ct', rawRolesData: any[]): string {
  // Safety check - ensure rawRolesData is an array
  if (!Array.isArray(rawRolesData) || rawRolesData.length === 0) {
    return 'Support'; // Fallback when data is not loaded
  }
  
  // Find player's role information
  const playerRoleInfo = rawRolesData.find(r => r.playerName === playerName);
  
  if (!playerRoleInfo) {
    return 'Support'; // Fallback for unknown players
  }
  
  // Get the appropriate tactical role for the side
  const tacticalRole = side === 't' ? playerRoleInfo.tRole : playerRoleInfo.ctRole;
  
  // If player is IGL, show dual role: "IGL + Tactical Role"
  if (playerRoleInfo.isIGL) {
    return `IGL + ${tacticalRole}`;
  }
  
  // For non-IGLs, just show their tactical role
  return tacticalRole;
}

export default function TacticalInsightsPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Data fetching
  const { data: xyzData = [] } = useQuery<XYZPlayerData[]>({
    queryKey: ['/api/xyz/raw'],
  });

  const { data: playersData = [] } = useQuery<PlayerData[]>({
    queryKey: ['/api/players'],
  });

  // Raw role data for accessing IGL information and side-specific roles
  const { data: rawRolesData = [] } = useQuery<any[]>({
    queryKey: ['/api/raw/roles'],
  });

  // State for filtering and controls
  const [selectedRound, setSelectedRound] = useState('round_4');
  const [selectedTeam, setSelectedTeam] = useState('all');
  const [currentTick, setCurrentTick] = useState(0);
  const [insightType, setInsightType] = useState('positioning');
  const [showZones, setShowZones] = useState(true);

  // Load manual zones
  const manualZones = useMemo(() => {
    return loadManualZones();
  }, []);

  // Filtered data based on current selections
  const filteredData = useMemo(() => {
    let data = xyzData;
    
    // Round filter
    if (selectedRound !== 'all') {
      const roundNum = parseInt(selectedRound.split('_')[1]);
      data = data.filter(d => d.round_num === roundNum);
    }
    
    // Team filter
    if (selectedTeam !== 'all') {
      data = data.filter(d => d.side === selectedTeam);
    }
    
    return data;
  }, [xyzData, selectedRound, selectedTeam]);

  // Get unique ticks for timeline
  const uniqueTicks = useMemo(() => {
    const tickSet = new Set(filteredData.map(d => d.tick));
    const ticks = Array.from(tickSet).sort((a, b) => a - b);
    return ticks;
  }, [filteredData]);

  // Current tick data
  const currentTickData = useMemo(() => {
    if (uniqueTicks.length === 0) return [];
    const targetTick = uniqueTicks[currentTick] || uniqueTicks[0];
    return filteredData.filter(d => d.tick === targetTick);
  }, [filteredData, currentTick, uniqueTicks]);

  // Enhanced tactical insights with zone analysis
  const tacticalInsights = useMemo(() => {
    const insights = {
      zoneControl: new Map<string, {t: number, ct: number}>(),
      playerZones: new Map<string, {zone: string | null, role: string}>(),
      roleEffectiveness: new Map<string, number>(),
      strategicPositioning: new Map<string, number>()
    };

    // Zone control analysis
    currentTickData.forEach(point => {
      const playerZone = findPlayerZone(point.X, point.Y, manualZones);
      const zoneName = playerZone?.name || 'Unknown';
      
      if (!insights.zoneControl.has(zoneName)) {
        insights.zoneControl.set(zoneName, {t: 0, ct: 0});
      }
      
      const control = insights.zoneControl.get(zoneName)!;
      if (point.side === 't') control.t += 1;
      else control.ct += 1;

      // Player zone tracking with side-specific roles
      const playerData = playersData.find(p => p.name === point.name);
      if (playerData) {
        // Assign roles based on current side (T-side vs CT-side) with IGL dual role support
        const sideSpecificRole = getSideSpecificRole(point.name, point.side, rawRolesData);
        insights.playerZones.set(point.name, {
          zone: zoneName,
          role: sideSpecificRole
        });

        // Strategic positioning score based on zone value
        const strategicScore = playerZone ? playerZone.strategicValue : 0.1;
        insights.strategicPositioning.set(point.name, strategicScore);
      }
    });

    // Role effectiveness in current positioning
    insights.playerZones.forEach((data, playerName) => {
      const zone = manualZones.find(z => z.name === data.zone);
      const effectivenessScore = zone ? zone.strategicValue * 100 : 10;
      insights.roleEffectiveness.set(playerName, effectivenessScore);
    });

    return insights;
  }, [currentTickData, manualZones, playersData, rawRolesData]);

  // Enhanced canvas rendering with zones and roles
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw background
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      
      // Draw manual zones if enabled
      if (showZones && manualZones.length > 0) {
        manualZones.forEach(zone => {
          const topLeft = transformCS2Coordinates(zone.minX, zone.maxY);
          const bottomRight = transformCS2Coordinates(zone.maxX, zone.minY);
          
          const x = (topLeft.x / 100) * canvas.width;
          const y = (topLeft.y / 100) * canvas.height;
          const width = ((bottomRight.x - topLeft.x) / 100) * canvas.width;
          const height = ((bottomRight.y - topLeft.y) / 100) * canvas.height;

          // Zone background with strategic value opacity
          ctx.fillStyle = `rgba(255, 255, 255, ${zone.strategicValue * 0.1})`;
          ctx.fillRect(x, y, width, height);

          // Zone border
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(x, y, width, height);
          ctx.setLineDash([]);

          // Zone label
          ctx.fillStyle = '#ffffff';
          ctx.font = '10px Arial';
          ctx.textAlign = 'left';
          ctx.fillText(zone.name, x + 2, y + 12);
        });
      }
      
      // Draw tactical insights based on selected type
      if (insightType === 'positioning') {
        // Draw players with zone and role information
        currentTickData.forEach(point => {
          const pos = transformCS2Coordinates(point.X, point.Y);
          const x = (pos.x / 100) * canvas.width;
          const y = (pos.y / 100) * canvas.height;

          // Player data and zone
          const playerData = playersData.find(p => p.name === point.name);
          const playerZone = findPlayerZone(point.X, point.Y, manualZones);
          
          // Player dot size based on strategic positioning
          const strategicScore = tacticalInsights.strategicPositioning.get(point.name) || 0.1;
          const radius = 6 + (strategicScore * 8);

          // Draw player dot
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, 2 * Math.PI);
          ctx.fillStyle = point.side === 't' ? '#dc2626' : '#2563eb';
          ctx.globalAlpha = 0.8;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'white';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Role and zone indicator
          if (playerData) {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px Arial';
            ctx.textAlign = 'center';
            ctx.strokeStyle = 'black';
            ctx.lineWidth = 3;
            
            // Player name and role with dual role support for IGLs
            const sideSpecificRole = getSideSpecificRole(point.name, point.side, rawRolesData);
            const roleText = `${point.name} (${point.side.toUpperCase()}-${sideSpecificRole})`;
            ctx.strokeText(roleText, x, y - radius - 15);
            ctx.fillText(roleText, x, y - radius - 15);
            
            // Zone name if in a zone
            if (playerZone) {
              ctx.font = '8px Arial';
              ctx.strokeText(playerZone.name, x, y - radius - 3);
              ctx.fillText(playerZone.name, x, y - radius - 3);
            }
          }

          // Health indicator
          ctx.fillStyle = point.health > 50 ? '#10b981' : point.health > 25 ? '#f59e0b' : '#ef4444';
          ctx.fillRect(x - 8, y + radius + 2, 16, 3);
          ctx.fillStyle = '#000000';
          ctx.fillRect(x - 8, y + radius + 2, 16 * (point.health / 100), 3);
        });
      } else if (insightType === 'movement') {
        // Enhanced movement analysis (placeholder for heatmap integration)
        currentTickData.forEach(point => {
          const pos = transformCS2Coordinates(point.X, point.Y);
          const x = (pos.x / 100) * canvas.width;
          const y = (pos.y / 100) * canvas.height;

          // Draw basic movement indicator for now
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, 2 * Math.PI);
          ctx.fillStyle = point.side === 't' ? '#dc262680' : '#2563eb80';
          ctx.fill();
          
          ctx.fillStyle = '#ffffff';
          ctx.font = '8px Arial';
          ctx.textAlign = 'center';
          ctx.fillText(point.name, x, y - 8);
        });
        
        // Note: Full heatmap integration will come in Phase 2
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('Movement Patterns - Heatmap Integration Coming Soon', canvas.width / 2, 30);
      }
    };
    img.src = infernoRadarPath;
  }, [currentTickData, playersData, insightType, manualZones, showZones, tacticalInsights]);



  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
          Tactical Insights
        </h1>
        <p className="text-muted-foreground">
          Advanced tactical analysis using authentic PIV data and positional intelligence
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Controls Panel */}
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

              <div>
                <label className="text-sm font-medium mb-2 block">Insight Type</label>
                <Select value={insightType} onValueChange={setInsightType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="positioning">Tactical Positioning</SelectItem>
                    <SelectItem value="movement">Movement Patterns</SelectItem>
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

          {/* Zone Control */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                Zone Control
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Array.from(tacticalInsights.zoneControl.entries())
                  .filter(([zone]) => zone !== 'Unknown')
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
                {manualZones.length === 0 && (
                  <div className="text-xs text-muted-foreground">
                    No manual zones loaded
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Role Analysis */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-4 h-4" />
                Role Analysis
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Array.from(tacticalInsights.playerZones.entries())
                  .map(([playerName, data]) => (
                    <div key={playerName} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">{playerName}</span>
                        <Badge variant="outline" className="text-xs">
                          {data.role}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Zone: {data.zone || 'Outside zones'}
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>

          {/* Strategic Metrics */}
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
                  <span>Players in Zones:</span>
                  <Badge variant="secondary">
                    {Array.from(tacticalInsights.playerZones.values())
                      .filter(p => p.zone && p.zone !== 'Unknown').length}
                  </Badge>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Controlled Zones:</span>
                  <Badge variant="default">
                    {tacticalInsights.zoneControl.size - (tacticalInsights.zoneControl.has('Unknown') ? 1 : 0)}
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

        {/* Main Canvas */}
        <div className="lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="w-5 h-5" />
                Tactical Analysis Map
              </CardTitle>
              <CardDescription>
                {insightType === 'positioning' ? 
                  'Zone-based tactical positioning with role identification and strategic value analysis' :
                  'Movement patterns and flow analysis (Heatmap integration coming in Phase 2)'
                }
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