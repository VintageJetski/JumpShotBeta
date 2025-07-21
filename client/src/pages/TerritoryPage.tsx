import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { MapPin, TrendingUp, Zap, Target, Activity, Play, Pause, RotateCcw, Eye, Shield, Users } from 'lucide-react';

// Import map assets
import infernoMapPath from '@assets/De_inferno_GS_1749671392877.jpg';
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

// Accurate CS2 de_inferno map coordinate mapping based on actual round 4 data  
const INFERNO_MAP_CONFIG = {
  // Real coordinate bounds from round 4 data analysis (copied from working TacticalMapAnalysis)
  bounds: { 
    minX: -1675.62, maxX: 2644.97,  // Exact bounds from data
    minY: -755.62, maxY: 3452.23    // Exact bounds from data
  },
  // Zone labels positioned using AUTHENTIC spawn coordinates from place column
  zones: {
    'T_SPAWN': { 
      bounds: { minX: -1700, maxX: -1500, minY: 280, maxY: 450 },
      color: '#22c55e', name: 'T Spawn', priority: 'low'
    },
    'CONSTRUCTION': { 
      bounds: { minX: -600, maxX: -200, minY: -800, maxY: -400 },
      color: '#8b5cf6', name: 'Construction', priority: 'high'
    },
    'SPOOLS': { 
      bounds: { minX: -1200, maxX: -800, minY: -200, maxY: 200 },
      color: '#dc2626', name: 'Spools', priority: 'medium'
    },
    'GRILL': { 
      bounds: { minX: -600, maxX: -200, minY: -600, maxY: -200 },
      color: '#f59e0b', name: 'Grill', priority: 'medium'
    },
    'TRUCK': { 
      bounds: { minX: -400, maxX: 200, minY: -800, maxY: -400 },
      color: '#8b5cf6', name: 'Truck', priority: 'medium'
    },
    'CONNECTOR': { 
      bounds: { minX: -200, maxX: 400, minY: 200, maxY: 600 },
      color: '#8b5cf6', name: 'Connector', priority: 'medium'
    },
    'WELL': { 
      bounds: { minX: 1200, maxX: 1600, minY: -400, maxY: 0 },
      color: '#22c55e', name: 'Well', priority: 'medium'
    },
    'APARTMENTS': { 
      bounds: { minX: -800, maxX: -200, minY: -400, maxY: 200 },
      color: '#3b82f6', name: 'Apartments', priority: 'high'
    },
    'UNDERPASS': { 
      bounds: { minX: -600, maxX: -200, minY: 200, maxY: 600 },
      color: '#f59e0b', name: 'Underpass', priority: 'high'
    },
    'BOILER': { 
      bounds: { minX: -1200, maxX: -800, minY: 600, maxY: 1000 },
      color: '#8b5cf6', name: 'Boiler', priority: 'low'
    },
    'ALLEY': { 
      bounds: { minX: -1000, maxX: -600, minY: 1000, maxY: 1400 },
      color: '#dc2626', name: 'Alley', priority: 'medium'
    },
    'BANANA': { 
      bounds: { minX: -1000, maxX: -300, minY: 2000, maxY: 3000 },
      color: '#eab308', name: 'Banana', priority: 'medium'
    },
    'B_SITE': { 
      bounds: { minX: -200, maxX: 400, minY: 2600, maxY: 3200 },
      color: '#dc2626', name: 'B Site', priority: 'high'
    },
    'NEWBOX': { 
      bounds: { minX: 400, maxX: 800, minY: 2600, maxY: 3000 },
      color: '#f59e0b', name: 'New Box', priority: 'medium'
    },
    'FOUNTAIN': { 
      bounds: { minX: 0, maxX: 400, minY: 2000, maxY: 2400 },
      color: '#a3a3a3', name: 'Fountain', priority: 'medium'
    },
    'SPEEDWAY': { 
      bounds: { minX: 0, maxX: 400, minY: 1600, maxY: 2000 },
      color: '#a3a3a3', name: 'Speedway', priority: 'medium'
    },
    'MIDDLE': { 
      bounds: { minX: 400, maxX: 1200, minY: 800, maxY: 1400 },
      color: '#a3a3a3', name: 'Middle', priority: 'high'
    },
    'ARCH': { 
      bounds: { minX: 600, maxX: 1000, minY: 1400, maxY: 2000 },
      color: '#dc2626', name: 'Arch', priority: 'medium'
    },
    'QUAD': { 
      bounds: { minX: 800, maxX: 1200, minY: 1600, maxY: 2200 },
      color: '#dc2626', name: 'Quad', priority: 'medium'
    },
    'A_SITE': { 
      bounds: { minX: 1200, maxX: 2000, minY: 800, maxY: 1600 },
      color: '#3b82f6', name: 'A Site', priority: 'high'
    },
    'BALCONY': { 
      bounds: { minX: 1600, maxX: 2200, minY: 400, maxY: 800 },
      color: '#22c55e', name: 'Balcony', priority: 'medium'
    },
    'CT_SPAWN': { 
      bounds: { minX: 2290, maxX: 2500, minY: 2000, maxY: 2160 },
      color: '#22c55e', name: 'CT Spawn', priority: 'low'
    }
  }
};

// Convert CS2 coordinates to map percentage with proper scaling (IDENTICAL to TacticalMapAnalysis)
function coordToMapPercent(x: number, y: number): { x: number, y: number } {
  const { bounds } = INFERNO_MAP_CONFIG;
  
  // Apply padding to ensure all coordinates fit within the visible map area
  const padding = 0.08; // 8% padding - reduced to better fit players in spawn zones
  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxY - bounds.minY;
  
  const mapX = ((x - bounds.minX) / width) * (1 - 2 * padding) + padding;
  const mapY = ((y - bounds.minY) / height) * (1 - 2 * padding) + padding;
  
  // Invert Y coordinate for proper map orientation
  return { 
    x: Math.max(0, Math.min(100, mapX * 100)), 
    y: Math.max(0, Math.min(100, (1 - mapY) * 100)) 
  };
}

// IDENTICAL zone detection logic from TacticalMapAnalysis
function isPlayerInZone(playerX: number, playerY: number, zoneRect: {x: number, y: number, w: number, h: number}): boolean {
  // Convert player world coordinates to canvas coordinates
  const pos = coordToMapPercent(playerX, playerY);
  const canvasX = (pos.x / 100) * 800; // Canvas width
  const canvasY = (pos.y / 100) * 600; // Canvas height
  
  return canvasX >= zoneRect.x && 
         canvasX <= zoneRect.x + zoneRect.w &&
         canvasY >= zoneRect.y && 
         canvasY <= zoneRect.y + zoneRect.h;
}

// Determine which zone a player is in using manually mapped zones (IDENTICAL to TacticalMapAnalysis)
function getPlayerZone(x: number, y: number, mappedZones?: Map<string, {x: number, y: number, w: number, h: number}>): string {
  // Always try to load manually mapped zones first
  let actualMappedZones = mappedZones;
  if (!actualMappedZones || actualMappedZones.size === 0) {
    const saved = localStorage.getItem('infernoZoneMapping');
    if (saved) {
      try {
        const zonesObject = JSON.parse(saved);
        actualMappedZones = new Map(Object.entries(zonesObject));
        console.log('✅ LOADED HARDCODED ZONES:', actualMappedZones.size, 'zones for analysis');
      } catch (error) {
        console.error('❌ ERROR LOADING ZONES:', error);
      }
    }
  }
  
  // Do NOT load fallback zones - only use manually mapped zones
  
  // Check manually mapped zones for player position
  if (actualMappedZones && actualMappedZones.size > 0) {
    for (const [zoneKey, zoneRect] of actualMappedZones) {
      if (isPlayerInZone(x, y, zoneRect)) {
        return zoneKey;
      }
    }
  }
  
  return 'UNKNOWN';
}

export default function TerritoryPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Data fetching
  const { data: xyzData = [] } = useQuery<XYZPlayerData[]>({
    queryKey: ['/api/xyz/raw'],
  });

  // State for filtering and controls
  const [selectedRound, setSelectedRound] = useState('round_4');
  const [selectedPlayer, setSelectedPlayer] = useState('all');
  const [currentTick, setCurrentTick] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [viewMode, setViewMode] = useState('positions');

  // Territory Control specific state
  const [mappedZones, setMappedZones] = useState<Map<string, {x: number, y: number, w: number, h: number}>>(new Map());
  const [isMapping, setIsMapping] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [draggedZone, setDraggedZone] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [resizingZone, setResizingZone] = useState<string | null>(null);
  const [resizeHandle, setResizeHandle] = useState<'tl' | 'tr' | 'bl' | 'br' | null>(null);

  // Get mouse position on canvas (exact copy from original)
  const getMousePos = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY
    };
  }, []);

  // Check if mouse is over a resize handle (exact copy from original)
  const getResizeHandle = useCallback((mouseX: number, mouseY: number, zone: {x: number, y: number, w: number, h: number}) => {
    const handleSize = 12;
    const handles = [
      { type: 'tl', x: zone.x - handleSize/2, y: zone.y - handleSize/2 },
      { type: 'tr', x: zone.x + zone.w - handleSize/2, y: zone.y - handleSize/2 },
      { type: 'bl', x: zone.x - handleSize/2, y: zone.y + zone.h - handleSize/2 },
      { type: 'br', x: zone.x + zone.w - handleSize/2, y: zone.y + zone.h - handleSize/2 }
    ];
    
    for (const handle of handles) {
      if (mouseX >= handle.x && mouseX <= handle.x + handleSize &&
          mouseY >= handle.y && mouseY <= handle.y + handleSize) {
        return handle.type as 'tl' | 'tr' | 'bl' | 'br';
      }
    }
    return null;
  }, []);

  // Check if mouse is over a zone (exact copy from original)
  const getZoneAtPosition = useCallback((mouseX: number, mouseY: number) => {
    for (const [zoneKey, zone] of mappedZones) {
      if (mouseX >= zone.x && mouseX <= zone.x + zone.w &&
          mouseY >= zone.y && mouseY <= zone.y + zone.h) {
        return zoneKey;
      }
    }
    return null;
  }, [mappedZones]);

  // Available zone names for mapping (no coordinates)
  const ZONE_NAMES = [
    'T_SPAWN', 'CONSTRUCTION', 'GRILL', 'TRUCK', 
    'WELL', 'TERRACE', 'BANANA', 'T_RAMP', 'KITCHEN', 
    'APARTMENTS', 'BALCONY', 'SECOND_ORANGES', 'BRIDGE', 'STAIRS', 
    'ARCH', 'LIBRARY', 'A_LONG', 'MIDDLE', 'TOP_MID', 'PIT', 
    'A_SHORT', 'NEWBOX', 'CT_SPAWN', 'A_SITE', 'B_SITE',
    'BOILER', 'SPEEDWAY', 'GRAVEYARD', 'MOTO', 
    'LONG_HALL', 'CUBBY', 'SANDBAGS', '2ND_MID', 'DARK', 
    'T_APPS', 'COFFINS', 'UNDERPASS', 'CT'
  ];

  // Load only manually mapped zones from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('infernoZoneMapping');
    if (saved) {
      try {
        const zonesObject = JSON.parse(saved);
        const manualZones = new Map(Object.entries(zonesObject));
        setMappedZones(manualZones);
        console.log('✅ LOADED MANUAL ZONES:', manualZones.size, 'zones');
      } catch (error) {
        console.error('Error loading manual zones:', error);
        setMappedZones(new Map());
      }
    } else {
      setMappedZones(new Map());
    }
  }, []);

  // Save zones to localStorage (exact copy from original)
  const saveMappedZones = () => {
    const zonesObject = Object.fromEntries(mappedZones);
    localStorage.setItem('infernoZoneMapping', JSON.stringify(zonesObject));
    console.log('✅ SAVED', mappedZones.size, 'ZONES TO LOCALSTORAGE');
  };

  // Load zones from localStorage (exact copy from original)  
  const loadMappedZones = () => {
    const saved = localStorage.getItem('infernoZoneMapping');
    if (saved) {
      try {
        const zonesObject = JSON.parse(saved);
        setMappedZones(new Map(Object.entries(zonesObject)));
        console.log('✅ LOADED', Object.keys(zonesObject).length, 'ZONES FROM LOCALSTORAGE');
      } catch (error) {
        console.error('❌ ERROR LOADING ZONES:', error);
      }
    } else {
      console.log('ℹ️ NO SAVED ZONES FOUND');
    }
  };

  // Add a new zone for mapping (exact copy from original)
  const addZone = (zoneName: string) => {
    const newZone = { 
      x: 350, // Center of 800px canvas
      y: 275, // Center of 600px canvas
      w: 100, 
      h: 50 
    };
    setMappedZones(prev => new Map(prev).set(zoneName, newZone));
  };

  // Delete a zone (exact copy from original)
  const deleteZone = (zoneName: string) => {
    setMappedZones(prev => {
      const newMap = new Map(prev);
      newMap.delete(zoneName);
      return newMap;
    });
  };

  // Filtered data based on current selections with DEBUG logging
  const filteredData = useMemo(() => {
    let data = xyzData;
    
    console.log('🔍 DATA FILTERING DEBUG:');
    console.log('- Raw XYZ data length:', data.length);
    console.log('- Selected round:', selectedRound);
    console.log('- Selected player:', selectedPlayer);
    
    // Round filter
    if (selectedRound !== 'all') {
      const roundNum = parseInt(selectedRound.split('_')[1]);
      console.log('- Filtering for round:', roundNum);
      data = data.filter(d => d.round_num === roundNum);
      console.log('- After round filter:', data.length);
    }
    
    // Player filter
    if (selectedPlayer !== 'all') {
      console.log('- Filtering for player:', selectedPlayer);
      data = data.filter(d => d.name === selectedPlayer);
      console.log('- After player filter:', data.length);
    }
    
    if (data.length > 0) {
      console.log('- Sample filtered data:', data.slice(0, 3));
      const rounds = [...new Set(data.map(d => d.round_num))];
      console.log('- Available rounds in data:', rounds.slice(0, 10));
    }
    
    return data;
  }, [xyzData, selectedRound, selectedPlayer]);

  // Get unique ticks for timeline
  const uniqueTicks = useMemo(() => {
    const ticks = [...new Set(filteredData.map(d => d.tick))].sort((a, b) => a - b);
    return ticks;
  }, [filteredData]);

  // Current tick data
  const currentTickData = useMemo(() => {
    if (uniqueTicks.length === 0) return [];
    const targetTick = uniqueTicks[currentTick] || uniqueTicks[0];
    return filteredData.filter(d => d.tick === targetTick);
  }, [filteredData, currentTick, uniqueTicks]);

  // AUTHENTIC KILL EVENT DETECTION with enhanced debugging
  const getUniqueKillEvents = useCallback((data: XYZPlayerData[]) => {
    const killEvents: Array<{
      player: string;
      side: 't' | 'ct';
      tick: number;
      coords: [number, number];
      zone: string;
    }> = [];
    
    const playerHealthTracker = new Map<string, number>();
    
    // Sort by tick to process chronologically
    const sortedData = [...data].sort((a, b) => a.tick - b.tick);
    
    // DEBUG: Enhanced logging for understanding coordinate and filtering issues
    if (data.length > 0) {
      console.log('🔍 ENHANCED KILL DETECTION DEBUG:');
      
      // Check spawn coordinate detection
      const spawnData = sortedData.filter(d => d.place === 'TSpawn' || d.place === 'CTSpawn');
      console.log('🎯 SPAWN DETECTION:', {
        totalSpawnRecords: spawnData.length,
        tSpawns: spawnData.filter(d => d.place === 'TSpawn').length,
        ctSpawns: spawnData.filter(d => d.place === 'CTSpawn').length
      });
      
      if (spawnData.length > 0) {
        const tSpawnSample = spawnData.filter(d => d.place === 'TSpawn')[0];
        const ctSpawnSample = spawnData.filter(d => d.place === 'CTSpawn')[0];
        
        console.log('📍 ACTUAL SPAWN COORDINATES:');
        if (tSpawnSample) {
          console.log(`T-Spawn: X=${tSpawnSample.X}, Y=${tSpawnSample.Y} (${tSpawnSample.name})`);
        }
        if (ctSpawnSample) {
          console.log(`CT-Spawn: X=${ctSpawnSample.X}, Y=${ctSpawnSample.Y} (${ctSpawnSample.name})`);
        }
      }
      
      // Sample health data
      const samplePoints = sortedData.slice(0, 20);
      console.log('💊 HEALTH DATA SAMPLE:');
      samplePoints.forEach(p => {
        console.log(`${p.name}: health=${p.health}, tick=${p.tick}, place=${p.place || 'none'}`);
      });
      
      // Player health distribution 
      const healthValues = [...new Set(sortedData.map(d => d.health))].sort((a, b) => a - b);
      console.log('💊 HEALTH VALUE DISTRIBUTION:', healthValues.slice(0, 20));
      
      const zeroHealthCount = sortedData.filter(d => d.health <= 0).length;
      console.log(`💀 ZERO/NEGATIVE HEALTH RECORDS: ${zeroHealthCount}/${sortedData.length}`);
    }

    for (const point of sortedData) {
      const lastHealth = playerHealthTracker.get(point.name);
      
      // Initialize with first health value seen
      if (lastHealth === undefined) {
        playerHealthTracker.set(point.name, point.health);
        continue;
      }
      
      // Kill detected: health dropped from alive to dead
      if (lastHealth > 0 && point.health <= 0) {
        const killEvent = {
          player: point.name,
          side: point.side,
          tick: point.tick,
          coords: [point.X, point.Y] as [number, number],
          zone: getPlayerZone(point.X, point.Y, mappedZones.size > 0 ? mappedZones : undefined)
        };
        killEvents.push(killEvent);
        
        // DEBUG: Log each kill detection
        console.log(`🔥 KILL DETECTED: ${point.name} (health ${lastHealth} → ${point.health}) at tick ${point.tick}`);
      }
      
      playerHealthTracker.set(point.name, point.health);
    }
    
    return killEvents;
  }, [mappedZones]);

  // Zone analytics with authentic kill events and territory control
  const zoneAnalytics = useMemo(() => {
    const analytics = new Map<string, {
      totalPresence: number;
      tPresence: number;
      ctPresence: number;
      contestIntensity: number;
      territoryControl: 'T' | 'CT' | 'Contested' | 'Neutral';
      tacticalEvents: Array<{icon: string, color: string, description: string}>;
      strategicValue: number;
      actualKills: number;
      killDetails: Array<{player: string, side: 't' | 'ct', tick: number}>;
      roundPresence: {total: number, t: number, ct: number};
    }>();

    // Get authentic kill events for the round
    const killEvents = getUniqueKillEvents(filteredData);
    
    // DEBUG: Log authentic kill events
    console.log('💀 AUTHENTIC KILL EVENTS DETECTED:', killEvents.length);
    if (killEvents.length > 0) {
      killEvents.forEach((kill, idx) => {
        const mapPercent = coordToMapPercent(kill.coords[0], kill.coords[1]);
        console.log(`Kill ${idx + 1}: ${kill.player} (${kill.side}) in ${kill.zone} at tick ${kill.tick}`);
        console.log(`  Coords: [${kill.coords[0].toFixed(1)}, ${kill.coords[1].toFixed(1)}] -> Map: [${mapPercent.x.toFixed(1)}%, ${mapPercent.y.toFixed(1)}%]`);
      });
      
      // Round timing analysis
      const allTicks = filteredData.map(d => d.tick).filter(t => !isNaN(t));
      if (allTicks.length > 0) {
        const minTick = Math.min(...allTicks);
        const maxTick = Math.max(...allTicks);
        const halfwayTick = minTick + ((maxTick - minTick) / 2);
        const killsAfterHalfway = killEvents.filter(k => k.tick > halfwayTick);
        
        console.log('⏱️ ROUND TIMING ANALYSIS:');
        console.log('- Round Duration (ticks):', maxTick - minTick);
        console.log('- Halfway Tick:', halfwayTick);
        console.log('- Kills After Halfway:', killsAfterHalfway.length);
        console.log('- Kill Distribution:', killEvents.map(k => `${k.zone}@${k.tick}`));
      }
    } else {
      console.log('⚠️ NO KILL EVENTS DETECTED - Checking health data distribution');
      const healthValues = filteredData.map(d => d.health);
      const uniqueHealths = [...new Set(healthValues)];
      console.log('- Unique health values:', uniqueHealths.slice(0, 10));
      console.log('- Health ≤ 0 records:', filteredData.filter(d => d.health <= 0).length);
      console.log('- Health > 0 records:', filteredData.filter(d => d.health > 0).length);
    }

    mappedZones.forEach((zone, zoneName) => {
      // Get position data for this zone FROM CURRENT ROUND ONLY
      const zoneData = currentTickData.filter(point => {
        return isPlayerInZone(point.X, point.Y, zone);
      });

      // Use living players for territory control at current tick
      const livingPlayers = zoneData.filter(p => p.health > 0);
      const tPresence = livingPlayers.filter(p => p.side === 't').length;
      const ctPresence = livingPlayers.filter(p => p.side === 'ct').length;
      const totalPresence = livingPlayers.length;

      // Also check entire round data for this zone for contest intensity calculation
      const allRoundZoneData = filteredData.filter(point => {
        return isPlayerInZone(point.X, point.Y, zone);
      });

      // Calculate round-wide presence for better analytics
      const roundLivingPlayers = allRoundZoneData.filter(p => p.health > 0);
      const roundTPresence = roundLivingPlayers.filter(p => p.side === 't').length;
      const roundCtPresence = roundLivingPlayers.filter(p => p.side === 'ct').length;
      const roundTotalPresence = roundLivingPlayers.length;

      // Get actual kill events in this zone
      const zoneKillEvents = killEvents.filter(kill => kill.zone === zoneName);
      
      // Calculate contest intensity based on ENTIRE ROUND data for this zone
      const tickGroups = new Map<number, {t: number, ct: number, hasKill: boolean}>();
      allRoundZoneData.filter(p => p.health > 0).forEach(point => {
        if (!tickGroups.has(point.tick)) {
          tickGroups.set(point.tick, { t: 0, ct: 0, hasKill: false });
        }
        if (point.side === 't') {
          tickGroups.get(point.tick)!.t++;
        } else {
          tickGroups.get(point.tick)!.ct++;
        }
      });
      
      // Mark ticks with kill events for weighted contest intensity
      zoneKillEvents.forEach(kill => {
        if (tickGroups.has(kill.tick)) {
          tickGroups.get(kill.tick)!.hasKill = true;
        }
      });
      
      let contestedTicks = 0;
      let killWeightedTicks = 0;
      tickGroups.forEach(counts => {
        if (counts.t > 0 && counts.ct > 0) {
          contestedTicks++;
          // Weight ticks with actual kills more heavily
          if (counts.hasKill) {
            killWeightedTicks += 3; // Triple weight for combat ticks
          } else {
            killWeightedTicks += 1; // Normal weight for contested presence
          }
        }
      });
      
      // Contest intensity: base contestation + kill event weighting
      const baseIntensity = tickGroups.size > 0 ? contestedTicks / tickGroups.size : 0;
      const killWeight = zoneKillEvents.length > 0 ? Math.min(zoneKillEvents.length * 0.2, 0.4) : 0;
      const contestIntensity = Math.min(baseIntensity + killWeight, 1.0);

      // Determine territory control based on living player presence and kill events
      let territoryControl: 'T' | 'CT' | 'Contested' | 'Neutral' = 'Neutral';
      if (contestIntensity > 0.3 || zoneKillEvents.length > 0) {
        territoryControl = 'Contested';
      } else if (tPresence > ctPresence * 1.5) {
        territoryControl = 'T';
      } else if (ctPresence > tPresence * 1.5) {
        territoryControl = 'CT';
      }

      // Tactical events detection based on authentic events
      const tacticalEvents: Array<{icon: string, color: string, description: string}> = [];
      
      // Authentic kill events
      if (zoneKillEvents.length > 0) {
        tacticalEvents.push({
          icon: '💀',
          color: '#dc2626',
          description: `${zoneKillEvents.length} kills`
        });
      }

      // Utility usage patterns
      const flashedPlayers = livingPlayers.filter(p => p.flash_duration > 0);
      if (flashedPlayers.length > 5) {
        tacticalEvents.push({
          icon: '💨',
          color: '#8b5cf6',
          description: 'Heavy utility usage'
        });
      }

      // High activity zones
      if (livingPlayers.length > 50) {
        tacticalEvents.push({
          icon: '⚡',
          color: '#eab308',
          description: 'High activity zone'
        });
      }

      // Calculate strategic value based on zone importance and authentic activity
      const zoneImportance = INFERNO_MAP_CONFIG.zones[zoneName as keyof typeof INFERNO_MAP_CONFIG.zones];
      let strategicValue = 0.5; // Base value
      
      if (zoneImportance) {
        switch(zoneImportance.priority) {
          case 'high': strategicValue = 0.95; break;
          case 'medium': strategicValue = 0.7; break;
          case 'low': strategicValue = 0.5; break;
        }
      }

      // Adjust based on authentic activity
      if (contestIntensity > 0.5) strategicValue *= 1.2;
      if (zoneKillEvents.length > 0) strategicValue *= 1.1;
      if (totalPresence < 10) strategicValue *= 0.9;

      analytics.set(zoneName, {
        totalPresence,
        tPresence,
        ctPresence,
        contestIntensity,
        territoryControl,
        tacticalEvents,
        strategicValue: Math.min(strategicValue, 1.0),
        actualKills: zoneKillEvents.length,
        killDetails: zoneKillEvents.map(kill => ({
          player: kill.player,
          side: kill.side,
          tick: kill.tick
        })),
        roundPresence: {
          total: roundTotalPresence,
          t: roundTPresence,
          ct: roundCtPresence
        }
      });

      // DEBUG: Log zone analytics with authentic kills and current tick context
      if (zoneKillEvents.length > 0 || totalPresence > 0 || tickGroups.size > 10) {
        console.log(`📊 ZONE ${zoneName} ANALYTICS (Tick ${currentTick}):`);
        console.log('- Current Tick Living Players:', totalPresence);
        console.log('- Contest Intensity (Round):', contestIntensity.toFixed(3));
        console.log('- Strategic Value:', strategicValue.toFixed(2));
        console.log('- Territory Control:', territoryControl);
        console.log('- Actual Kills (Round):', zoneKillEvents.length);
        console.log('- Round Tick Groups:', tickGroups.size);
      }
    });

    return analytics;
  }, [mappedZones, filteredData]);

  // Canvas rendering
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
      
      // Draw zones if mapping mode
      if (isMapping) {
        mappedZones.forEach((zone, zoneName) => {
          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = 2;
          ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
          
          ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
          ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
          
          ctx.fillStyle = '#ffffff';
          ctx.font = '12px Arial';
          ctx.fillText(zoneName, zone.x + 5, zone.y + 15);
        });
      }
      
      // Draw manually mapped zones or mapping interface (exact copy from original)
      if (isMapping) {
        // Draw mapping interface - show all mapped zones with resize handles
        mappedZones.forEach((zone, key) => {
          // Draw zone boundary
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
          ctx.setLineDash([]);
          
          // Neutral zone fill (no red/green coloring)
          ctx.fillStyle = 'rgba(100, 100, 100, 0.1)';
          ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
          
          // Zone label
          const displayName = key === 'SITE' ? 'B SITE' : key.replace('_', ' ');
          ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
          ctx.fillRect(zone.x + 2, zone.y + 2, displayName.length * 7 + 6, 16);
          ctx.fillStyle = 'white';
          ctx.font = '11px sans-serif';
          ctx.fillText(displayName, zone.x + 5, zone.y + 13);
          
          // Resize handles
          const handleSize = 8;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          // Top-left
          ctx.fillRect(zone.x - handleSize/2, zone.y - handleSize/2, handleSize, handleSize);
          // Top-right
          ctx.fillRect(zone.x + zone.w - handleSize/2, zone.y - handleSize/2, handleSize, handleSize);
          // Bottom-left
          ctx.fillRect(zone.x - handleSize/2, zone.y + zone.h - handleSize/2, handleSize, handleSize);
          // Bottom-right
          ctx.fillRect(zone.x + zone.w - handleSize/2, zone.y + zone.h - handleSize/2, handleSize, handleSize);
        });
        
        // Show mapping instructions
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = '14px sans-serif';
        ctx.fillText('Drag zones to position them, drag corners to resize', 10, 30);
      } else {
        // Normal territory display - CLEAN VIEW with no zone boxes
        // Zones are used invisibly for data analysis only
        // No visual zone elements drawn in normal view
      }
      
      // Draw player positions with death markers and health
      currentTickData.forEach(point => {
        const pos = coordToMapPercent(point.X, point.Y);
        const x = (pos.x / 100) * canvas.width;
        const y = (pos.y / 100) * canvas.height;

        // Death marker for dead players
        if (point.health <= 0) {
          ctx.fillStyle = '#dc2626';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('💀', x, y + 4);
          
          // Player name for dead players
          ctx.fillStyle = 'white';
          ctx.font = '10px Arial';
          ctx.strokeStyle = 'black';
          ctx.lineWidth = 3;
          ctx.strokeText(point.name, x, y + 20);
          ctx.fillText(point.name, x, y + 20);
          return;
        }

        // Player dot for alive players
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, 2 * Math.PI);
        ctx.fillStyle = point.side === 't' ? '#dc2626' : '#2563eb';
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Health indicator
        if (point.health < 100) {
          ctx.fillStyle = point.health > 50 ? '#22c55e' : point.health > 25 ? '#eab308' : '#dc2626';
          ctx.fillRect(x - 8, y - 15, 16 * (point.health / 100), 3);
          
          // Health border
          ctx.strokeStyle = 'white';
          ctx.lineWidth = 1;
          ctx.strokeRect(x - 8, y - 15, 16, 3);
        }

        // Player name
        ctx.fillStyle = 'white';
        ctx.font = '10px Arial';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 3;
        ctx.strokeText(point.name, x, y + 20);
        ctx.fillText(point.name, x, y + 20);
      });
    };
    img.src = infernoRadarPath;
  }, [currentTickData, mappedZones, isMapping, zoneAnalytics]);

  // Handle mouse down for dragging/resizing (exact copy from original)
  const handleMouseDown = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isMapping || !canvasRef.current) return;
    
    const mousePos = getMousePos(event);
    
    // Check for resize handles first
    for (const [zoneKey, zone] of mappedZones) {
      const handle = getResizeHandle(mousePos.x, mousePos.y, zone);
      if (handle) {
        setResizingZone(zoneKey);
        setResizeHandle(handle);
        setIsDragging(true);
        return;
      }
    }
    
    // Check for zone dragging
    const zoneKey = getZoneAtPosition(mousePos.x, mousePos.y);
    if (zoneKey) {
      const zone = mappedZones.get(zoneKey)!;
      setDraggedZone(zoneKey);
      setDragOffset({ x: mousePos.x - zone.x, y: mousePos.y - zone.y });
      setIsDragging(true);
    }
  };

  // Handle mouse move for dragging/resizing (exact copy from original)
  const handleMouseMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isMapping || !canvasRef.current) return;
    
    const mousePos = getMousePos(event);
    
    if (isDragging) {
      if (resizingZone && resizeHandle) {
        // Handle resizing
        const zone = mappedZones.get(resizingZone);
        if (zone) {
          const newZone = { ...zone };
          
          switch (resizeHandle) {
            case 'tl':
              newZone.w += newZone.x - mousePos.x;
              newZone.h += newZone.y - mousePos.y;
              newZone.x = mousePos.x;
              newZone.y = mousePos.y;
              break;
            case 'tr':
              newZone.w = mousePos.x - newZone.x;
              newZone.h += newZone.y - mousePos.y;
              newZone.y = mousePos.y;
              break;
            case 'bl':
              newZone.w += newZone.x - mousePos.x;
              newZone.h = mousePos.y - newZone.y;
              newZone.x = mousePos.x;
              break;
            case 'br':
              newZone.w = mousePos.x - newZone.x;
              newZone.h = mousePos.y - newZone.y;
              break;
          }
          
          // Ensure minimum size
          newZone.w = Math.max(20, newZone.w);
          newZone.h = Math.max(20, newZone.h);
          
          setMappedZones(prev => new Map(prev).set(resizingZone, newZone));
        }
      } else if (draggedZone) {
        // Handle dragging
        const zone = mappedZones.get(draggedZone);
        if (zone) {
          setMappedZones(prev => new Map(prev).set(draggedZone, {
            ...zone,
            x: mousePos.x - dragOffset.x,
            y: mousePos.y - dragOffset.y
          }));
        }
      }
    }
  };

  // Handle mouse up (exact copy from original)
  const handleMouseUp = () => {
    setIsDragging(false);
    setDraggedZone(null);
    setResizingZone(null);
    setResizeHandle(null);
    
    // Auto-save zones after any modification
    setTimeout(() => {
      const zonesObject = Object.fromEntries(mappedZones);
      localStorage.setItem('infernoZoneMapping', JSON.stringify(zonesObject));
      console.log('✅ AUTO-SAVED', mappedZones.size, 'ZONES TO LOCALSTORAGE');
    }, 100);
  };

  // Get unique players for dropdown
  const uniquePlayers = useMemo(() => {
    return [...new Set(xyzData.map(d => d.name))].sort();
  }, [xyzData]);

  // Playback effect for auto-advancing timeline
  useEffect(() => {
    if (!isPlaying || filteredData.length === 0) return;
    
    const maxTick = Math.max(...filteredData.map(d => d.tick));
    
    const interval = setInterval(() => {
      setCurrentTick(prev => {
        if (prev >= maxTick) {
          setIsPlaying(false);
          return 0; // Reset to beginning
        }
        return prev + Math.ceil(playbackSpeed * 64 / 10); // Advance by 6.4 ticks per frame at 1x (smooth 10fps)
      });
    }, 100); // Update 10 times per second for smooth playback without flashing
    
    return () => clearInterval(interval);
  }, [isPlaying, playbackSpeed, filteredData]);

  // Playback control functions
  const togglePlayback = () => {
    if (!isPlaying && filteredData.length > 0) {
      const maxTick = Math.max(...filteredData.map(d => d.tick));
      if (currentTick >= maxTick) {
        setCurrentTick(0); // Restart from beginning if at end
      }
    }
    setIsPlaying(!isPlaying);
  };

  const resetPlayback = () => {
    setCurrentTick(0);
    setIsPlaying(false);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
          Territory Control Analysis
        </h1>
        <p className="text-muted-foreground">
          Manual zone mapping and territorial control analysis using authentic Round 4 position data
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Controls Panel - Fixed Position */}
        <div className="space-y-4">
          <Card className="sticky top-6 z-10">
            <CardHeader>
              <CardTitle>Zone Mapping Controls</CardTitle>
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

              {/* Playback Controls */}
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Button 
                    variant={isPlaying ? "secondary" : "default"}
                    size="sm"
                    onClick={togglePlayback}
                    className="flex-1"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </Button>
                  <Button 
                    variant="outline"
                    size="sm"
                    onClick={resetPlayback}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </Button>
                </div>
                
                <div>
                  <label className="text-sm font-medium mb-2 block">Speed: {playbackSpeed}x</label>
                  <Select value={playbackSpeed.toString()} onValueChange={(value) => setPlaybackSpeed(Number(value))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1x (Realtime)</SelectItem>
                      <SelectItem value="2">2x Speed</SelectItem>
                      <SelectItem value="4">4x Speed</SelectItem>
                      <SelectItem value="8">8x Speed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex gap-2">
                <Button 
                  variant="destructive" 
                  size="sm"
                  onClick={() => {
                    localStorage.removeItem('infernoZoneMapping');
                    setMappedZones(new Map());
                    console.log('🧹 CLEARED CORRUPTED ZONES');
                  }}
                  className="flex-1"
                >
                  Clear Zones
                </Button>
                <Button 
                  variant={isMapping ? "secondary" : "default"} 
                  size="sm"
                  onClick={() => setIsMapping(!isMapping)}
                  className="flex-1"
                >
                  {isMapping ? 'Stop Mapping' : 'Start Zone Mapping'}
                </Button>
              </div>
              
              {isMapping && (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => addZone('NEW_ZONE')}
                    >
                      Add Zone
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={saveMappedZones}
                    >
                      Save Zones
                    </Button>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Zones: {mappedZones.size} mapped
                  </div>
                </div>
              )}

              <div>
                <label className="text-sm font-medium mb-2 block">Timeline</label>
                <Slider
                  value={[currentTick]}
                  onValueChange={([value]) => setCurrentTick(value)}
                  min={Math.min(...uniqueTicks)}
                  max={Math.max(...uniqueTicks)}
                  step={64}
                  className="w-full"
                  disabled={isPlaying}
                />
                <div className="text-xs text-muted-foreground mt-1">
                  Tick: {currentTick} ({Math.max(...uniqueTicks)})
                </div>
              </div>
            </CardContent>
          </Card>


        </div>

        {/* Sophisticated Zone Management (exact copy from original) */}
        {isMapping && (
          <div className="lg:col-span-4 mb-6">
            <Card>
              <CardHeader>
                <CardTitle>Zone Management</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setIsMapping(false)} className="bg-red-600 hover:bg-red-700">
                    Exit Mapping
                  </Button>
                  <Button onClick={() => saveMappedZones()} className="bg-green-600 hover:bg-green-700">
                    Save Zones
                  </Button>
                  <Button onClick={() => loadMappedZones()} variant="outline">
                    Load Zones
                  </Button>
                  <Button onClick={() => setMappedZones(new Map())} variant="destructive">
                    Clear Top-Left
                  </Button>
                </div>
                
                <div className="grid grid-cols-4 gap-2">
                  {ZONE_NAMES.map(zoneName => {
                    const isMapped = mappedZones.has(zoneName);
                    return (
                      <Button
                        key={zoneName}
                        onClick={() => isMapped ? deleteZone(zoneName) : addZone(zoneName)}
                        variant={isMapped ? "default" : "outline"}
                        size="sm"
                        className={`text-xs h-8 ${isMapped ? 'bg-blue-600 hover:bg-blue-700' : 'hover:bg-gray-700'}`}
                      >
                        {isMapped && <span className="mr-1">✓</span>}
                        {zoneName.replace('_', ' ')}
                      </Button>
                    );
                  })}
                </div>
                
                <div className="text-xs text-gray-400 mt-2">
                  Click zone names to add/remove from map. Blue zones are currently mapped.
                  Drag zones on map to position them, drag corners to resize.
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Zone Analysis and Map Column */}
        <div className="lg:col-span-3 space-y-6">
          {/* Zone Analysis - Above Map */}
          {zoneAnalytics.size > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Activity className="w-5 h-5" />
                  Zone Analysis
                </CardTitle>
                <CardDescription>
                  Territory control and contest intensity by zone
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from(zoneAnalytics.entries())
                    .filter(([_, analytics]) => analytics.contestIntensity > 0.05 || analytics.actualKills > 0 || analytics.totalPresence > 5)
                    .sort((a, b) => b[1].contestIntensity - a[1].contestIntensity)
                    .slice(0, 6)
                    .map(([zoneName, analytics]) => (
                    <Card key={zoneName} className="bg-slate-800/50 border-slate-700">
                      <CardContent className="p-4">
                        <div className="space-y-3">
                          <div className="flex justify-between items-start">
                            <h4 className="font-semibold text-white text-base">{zoneName.replace('_', ' ')}</h4>
                            <Badge 
                              className="ml-2 text-xs"
                              variant={
                                analytics.territoryControl === 'T' ? 'destructive' :
                                analytics.territoryControl === 'CT' ? 'default' :
                                analytics.territoryControl === 'Contested' ? 'secondary' : 'outline'
                              }
                            >
                              {analytics.territoryControl}
                            </Badge>
                          </div>
                          
                          <div className="space-y-2">
                            <div>
                              <div className="text-slate-400 text-sm mb-1">Contest Intensity</div>
                              <div className="font-bold text-orange-400 text-lg">
                                {(analytics.contestIntensity * 100).toFixed(0)}%
                              </div>
                            </div>
                            
                            <div>
                              <div className="text-slate-400 text-sm mb-1">Kills</div>
                              <div className="font-bold text-red-400 text-lg">
                                {analytics.actualKills}
                              </div>
                              {analytics.killDetails.length > 0 && (
                                <div className="text-xs text-slate-300 mt-1">
                                  {analytics.killDetails.map((kill, idx) => (
                                    <span key={idx} className={`${kill.side === 't' ? 'text-red-300' : 'text-blue-300'}`}>
                                      {kill.player}
                                      {idx < analytics.killDetails.length - 1 ? ', ' : ''}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex justify-between items-center text-sm pt-2 border-t border-slate-700">
                            <div className="text-red-400">T: {Math.round(analytics.roundPresence.t / 64)}s</div>
                            <div className="text-blue-400">CT: {Math.round(analytics.roundPresence.ct / 64)}s</div>
                            <div className="text-slate-400">Total: {Math.round(analytics.roundPresence.total / 64)}s</div>
                          </div>
                          
                          <Progress 
                            value={analytics.contestIntensity * 100} 
                            className="h-2 mt-2"
                          />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Main Canvas */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="w-5 h-5" />
                Territory Control Map
              </CardTitle>
              <CardDescription>
                {isMapping ? 'Drag zones to position them on the map' : 'Territorial control analysis with contest intensity indicators'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <canvas
                ref={canvasRef}
                width={800}
                height={600}
                className="w-full border rounded-lg bg-gray-900 cursor-pointer"
                style={{ maxWidth: '100%', height: 'auto' }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}