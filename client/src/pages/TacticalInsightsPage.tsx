import React, { useRef, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import infernoMapUrl from '@assets/De_inferno_GS_1749671392877.jpg';

// XYZ coordinate data interface
interface XYZPlayerData {
  X: number;
  Y: number;
  Z: number;
  side: 't' | 'ct';
  health: number;
  armor: number;
  flash_duration: number;
  velocity_X: number;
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

// CS2 coordinate transformation (ORIGINAL WORKING SYSTEM - DO NOT CHANGE)
const CS2_MAP_BOUNDS = {
  minX: -2100, maxX: 2850,
  minY: -1250, maxY: 3600
};

// ORIGINAL WORKING coordinate transformation with 8% padding
function transformCS2Coordinates(x: number, y: number): { x: number, y: number } {
  const padding = 0.08; // 8% padding that works perfectly for spawn positions
  const width = CS2_MAP_BOUNDS.maxX - CS2_MAP_BOUNDS.minX;
  const height = CS2_MAP_BOUNDS.maxY - CS2_MAP_BOUNDS.minY;
  
  const mapX = ((x - CS2_MAP_BOUNDS.minX) / width) * (1 - 2 * padding) + padding;
  const mapY = ((y - CS2_MAP_BOUNDS.minY) / height) * (1 - 2 * padding) + padding;
  
  return { 
    x: Math.max(0, Math.min(100, mapX * 100)), 
    y: Math.max(0, Math.min(100, 100 - mapY))
  };
}

// Load manual zones from localStorage - MINIMAL FIX: just change the key
function loadManualZones(): Zone[] {
  try {
    const storedZones = localStorage.getItem('infernoZoneMapping'); // Fixed key
    if (storedZones) {
      const zonesObject = JSON.parse(storedZones);
      // Convert Territory Control canvas zones to CS2 world coordinates 
      const zones: Zone[] = [];
      Object.entries(zonesObject).forEach(([name, rect]: [string, any]) => {
        // Simple conversion from canvas to world coordinates
        const minX = ((rect.x / 800) - 0.08) / 0.84 * (CS2_MAP_BOUNDS.maxX - CS2_MAP_BOUNDS.minX) + CS2_MAP_BOUNDS.minX;
        const maxX = (((rect.x + rect.w) / 800) - 0.08) / 0.84 * (CS2_MAP_BOUNDS.maxX - CS2_MAP_BOUNDS.minX) + CS2_MAP_BOUNDS.minX;
        const minY = (((600 - (rect.y + rect.h)) / 600) - 0.08) / 0.84 * (CS2_MAP_BOUNDS.maxY - CS2_MAP_BOUNDS.minY) + CS2_MAP_BOUNDS.minY;
        const maxY = (((600 - rect.y) / 600) - 0.08) / 0.84 * (CS2_MAP_BOUNDS.maxY - CS2_MAP_BOUNDS.minY) + CS2_MAP_BOUNDS.minY;
        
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
  if (name.includes('banana') || name.includes('apartments') || name.includes('middle')) return 0.95;
  if (name.includes('site') || name.includes('a_') || name.includes('b_')) return 0.70;
  if (name.includes('long') || name.includes('short') || name.includes('pit')) return 0.70;
  if (name.includes('boiler') || name.includes('graveyard') || name.includes('speedway')) return 0.60;
  if (name.includes('spawn')) return 0.00;
  return 0.50;
}

// Check if a point is within a zone (ORIGINAL WORKING SYSTEM)
function isPointInZone(x: number, y: number, zone: Zone): boolean {
  return x >= zone.minX && x <= zone.maxX && y >= zone.minY && y <= zone.maxY;
}

// Find which zone a player is in (ORIGINAL WORKING SYSTEM)
function findPlayerZone(x: number, y: number, zones: Zone[]): Zone | null {
  return zones.find(zone => isPointInZone(x, y, zone)) || null;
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

  // Current tick data
  const currentTickData = useMemo(() => {
    if (filteredData.length === 0) return [];
    
    const ticks = [...new Set(filteredData.map(d => d.tick))].sort((a, b) => a - b);
    if (ticks.length === 0) return [];
    
    const targetTick = ticks[currentTick] || ticks[0];
    return filteredData.filter(d => d.tick === targetTick);
  }, [filteredData, currentTick]);

  // Calculate tactical insights
  const tacticalInsights = useMemo(() => {
    const insights = {
      zoneControl: new Map<string, {t: number, ct: number}>(),
      playerZones: new Map<string, {zone: string, role: string}>(),
      strategicPositioning: new Map<string, number>(),
      roleEffectiveness: new Map<string, number>()
    };

    // Process each player's current position
    currentTickData.forEach(point => {
      // Find which zone this player is in
      const playerZone = findPlayerZone(point.X, point.Y, manualZones);
      if (playerZone) {
        const zoneName = playerZone.name;
        
        // Initialize zone control tracking
        if (!insights.zoneControl.has(zoneName)) {
          insights.zoneControl.set(zoneName, {t: 0, ct: 0});
        }
        
        const control = insights.zoneControl.get(zoneName)!;
        if (point.side === 't') control.t += 1;
        else control.ct += 1;

        // Player zone tracking with authentic roles
        const playerData = playersData.find(p => p.name === point.name);
        if (playerData) {
          insights.playerZones.set(point.name, {
            zone: zoneName,
            role: playerData.role // Use authentic role from CSV
          });

          // Strategic positioning score based on zone value
          const strategicScore = playerZone.strategicValue;
          insights.strategicPositioning.set(point.name, strategicScore);
        }
      }
    });

    // Role effectiveness in current positioning
    insights.playerZones.forEach((data, playerName) => {
      const zone = manualZones.find(z => z.name === data.zone);
      const effectivenessScore = zone ? zone.strategicValue * 100 : 10;
      insights.roleEffectiveness.set(playerName, effectivenessScore);
    });

    return insights;
  }, [currentTickData, manualZones, playersData]);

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
            
            // Player name and role
            const roleText = `${point.name} (${point.side.toUpperCase()}-${playerData.role})`;
            ctx.strokeText(roleText, x, y - radius - 5);
            ctx.fillText(roleText, x, y - radius - 5);
            
            // Zone indicator if in a zone
            if (playerZone) {
              const zoneText = playerZone.name;
              ctx.strokeText(zoneText, x, y + radius + 15);
              ctx.fillText(zoneText, x, y + radius + 15);
            }
          }
        });
      }
    };
    
    img.src = infernoMapUrl;
  }, [currentTickData, manualZones, playersData, tacticalInsights, showZones, insightType]);

  // Get available rounds and ticks
  const availableRounds = useMemo(() => {
    const rounds = [...new Set(xyzData.map(d => d.round_num))].sort((a, b) => a - b);
    return rounds.map(r => ({ value: `round_${r}`, label: `Round ${r}` }));
  }, [xyzData]);

  const availableTicks = useMemo(() => {
    if (filteredData.length === 0) return [];
    const ticks = [...new Set(filteredData.map(d => d.tick))].sort((a, b) => a - b);
    return ticks.length;
  }, [filteredData]);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Tactical Insights</h1>
          <Badge variant="outline">{manualZones.length} zones loaded</Badge>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap gap-4">
          <Select value={selectedRound} onValueChange={setSelectedRound}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Select round" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Rounds</SelectItem>
              {availableRounds.map(round => (
                <SelectItem key={round.value} value={round.value}>
                  {round.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedTeam} onValueChange={setSelectedTeam}>
            <SelectTrigger className="w-32">
              <SelectValue placeholder="Team" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Both Teams</SelectItem>
              <SelectItem value="t">Terrorists</SelectItem>
              <SelectItem value="ct">Counter-Terrorists</SelectItem>
            </SelectContent>
          </Select>

          <Select value={insightType} onValueChange={setInsightType}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Insight Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="positioning">Positioning Analysis</SelectItem>
              <SelectItem value="roles">Role Effectiveness</SelectItem>
              <SelectItem value="zones">Zone Control</SelectItem>
            </SelectContent>
          </Select>

          <Button 
            variant={showZones ? "default" : "outline"} 
            onClick={() => setShowZones(!showZones)}
          >
            {showZones ? 'Hide' : 'Show'} Zones
          </Button>
        </div>

        {availableTicks > 0 && (
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium">Tick:</span>
            <input
              type="range"
              min={0}
              max={availableTicks - 1}
              value={currentTick}
              onChange={(e) => setCurrentTick(parseInt(e.target.value))}
              className="flex-1"
            />
            <span className="text-sm text-muted-foreground">
              {currentTick + 1} / {availableTicks}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Map Canvas */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Tactical Map Analysis</CardTitle>
            </CardHeader>
            <CardContent>
              <canvas
                ref={canvasRef}
                width={800}
                height={600}
                className="w-full h-auto border rounded"
                style={{ aspectRatio: '4/3' }}
              />
            </CardContent>
          </Card>
        </div>

        {/* Analysis Panels */}
        <div className="space-y-4">
          {/* Zone Control */}
          <Card>
            <CardHeader>
              <CardTitle>Zone Control</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Array.from(tacticalInsights.zoneControl.entries())
                  .sort(([,a], [,b]) => (b.t + b.ct) - (a.t + a.ct))
                  .slice(0, 6)
                  .map(([zone, control]) => (
                    <div key={zone} className="flex justify-between items-center">
                      <span className="text-sm font-medium">{zone}</span>
                      <div className="flex gap-2">
                        <Badge variant="destructive">{control.t}T</Badge>
                        <Badge variant="secondary">{control.ct}CT</Badge>
                      </div>
                    </div>
                  ))}
                {tacticalInsights.zoneControl.size === 0 && (
                  <p className="text-sm text-muted-foreground">No zone control data</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Role Analysis */}
          <Card>
            <CardHeader>
              <CardTitle>Role Analysis</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Array.from(tacticalInsights.playerZones.entries())
                  .slice(0, 8)
                  .map(([player, data]) => (
                    <div key={player} className="text-sm">
                      <div className="flex justify-between">
                        <span className="font-medium">{player}</span>
                        <Badge variant="outline">{data.role}</Badge>
                      </div>
                      <div className="text-muted-foreground">{data.zone}</div>
                    </div>
                  ))}
                {tacticalInsights.playerZones.size === 0 && (
                  <p className="text-sm text-muted-foreground">No player data</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Strategic Positioning */}
          <Card>
            <CardHeader>
              <CardTitle>Strategic Positioning</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Array.from(tacticalInsights.strategicPositioning.entries())
                  .sort(([,a], [,b]) => b - a)
                  .slice(0, 5)
                  .map(([player, score]) => (
                    <div key={player} className="flex justify-between items-center">
                      <span className="text-sm font-medium">{player}</span>
                      <Badge variant={score > 0.7 ? "default" : "secondary"}>
                        {Math.round(score * 100)}%
                      </Badge>
                    </div>
                  ))}
                {tacticalInsights.strategicPositioning.size === 0 && (
                  <p className="text-sm text-muted-foreground">No positioning data</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}