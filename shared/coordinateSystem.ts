/**
 * Unified CS2 Inferno Map Coordinate System
 * 
 * This module provides the single source of truth for:
 * - CS2 world coordinate transformations
 * - Manual zone coordinate conversions
 * - Canvas scaling and positioning
 * 
 * Based on the accurate coordinate system from tactical insights
 * that provides the most precise spawn positions.
 */

// Zone interface for manual zone mapping
export interface Zone {
  name: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  strategicValue: number;
}

// Canvas coordinate interface
export interface CanvasCoordinates {
  x: number;
  y: number;
}

// Normalized percentage coordinates (0-100)
export interface NormalizedCoordinates {
  x: number;
  y: number;
}

// CS2 world coordinates
export interface WorldCoordinates {
  x: number;
  y: number;
}

/**
 * Canonical CS2 Inferno map bounds
 * These bounds are derived from tactical insights analysis and provide
 * the most accurate coordinate mapping for spawn positions.
 */
export const CS2_MAP_BOUNDS = {
  minX: -2100,
  maxX: 2850,
  minY: -1250,
  maxY: 3600
} as const;

/**
 * Transform CS2 world coordinates to normalized percentage coordinates (0-100)
 * This is the master transformation function used across all features.
 */
export function transformCS2Coordinates(x: number, y: number): NormalizedCoordinates {
  const mapX = ((x - CS2_MAP_BOUNDS.minX) / (CS2_MAP_BOUNDS.maxX - CS2_MAP_BOUNDS.minX)) * 100;
  const mapY = ((y - CS2_MAP_BOUNDS.minY) / (CS2_MAP_BOUNDS.maxY - CS2_MAP_BOUNDS.minY)) * 100;
  
  return { 
    x: Math.max(0, Math.min(100, mapX)), 
    y: Math.max(0, Math.min(100, 100 - mapY))
  };
}

/**
 * Transform normalized coordinates back to CS2 world coordinates
 */
export function normalizedToCS2Coordinates(normalizedX: number, normalizedY: number): WorldCoordinates {
  const x = (normalizedX / 100) * (CS2_MAP_BOUNDS.maxX - CS2_MAP_BOUNDS.minX) + CS2_MAP_BOUNDS.minX;
  const y = ((100 - normalizedY) / 100) * (CS2_MAP_BOUNDS.maxY - CS2_MAP_BOUNDS.minY) + CS2_MAP_BOUNDS.minY;
  
  return { x, y };
}

/**
 * Transform normalized coordinates to canvas pixel coordinates
 */
export function normalizedToCanvas(normalizedX: number, normalizedY: number, canvasWidth: number, canvasHeight: number): CanvasCoordinates {
  return {
    x: (normalizedX / 100) * canvasWidth,
    y: (normalizedY / 100) * canvasHeight
  };
}

/**
 * Transform canvas coordinates to normalized coordinates
 */
export function canvasToNormalized(canvasX: number, canvasY: number, canvasWidth: number, canvasHeight: number): NormalizedCoordinates {
  return {
    x: (canvasX / canvasWidth) * 100,
    y: (canvasY / canvasHeight) * 100
  };
}

/**
 * Load manual zones from localStorage with unified coordinate conversion
 * This ensures all features use the same zone positioning system.
 */
export function loadManualZones(): Zone[] {
  try {
    const stored = localStorage.getItem('infernoZoneMapping');
    if (stored) {
      const zonesObject = JSON.parse(stored);
      const zones: Zone[] = [];
      
      Object.entries(zonesObject).forEach(([name, rect]: [string, any]) => {
        // Convert stored canvas coordinates to CS2 world coordinates
        // This uses the canonical conversion that matches tactical insights
        const topLeftNormalized = canvasToNormalized(rect.x, rect.y, 800, 600);
        const bottomRightNormalized = canvasToNormalized(rect.x + rect.w, rect.y + rect.h, 800, 600);
        
        const topLeft = normalizedToCS2Coordinates(topLeftNormalized.x, topLeftNormalized.y);
        const bottomRight = normalizedToCS2Coordinates(bottomRightNormalized.x, bottomRightNormalized.y);
        
        zones.push({
          name,
          minX: Math.min(topLeft.x, bottomRight.x),
          maxX: Math.max(topLeft.x, bottomRight.x),
          minY: Math.min(topLeft.y, bottomRight.y),
          maxY: Math.max(topLeft.y, bottomRight.y),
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

/**
 * Transform CS2 zone coordinates to canvas coordinates for rendering
 */
export function zoneToCanvas(zone: Zone, canvasWidth: number, canvasHeight: number): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const topLeft = transformCS2Coordinates(zone.minX, zone.maxY);
  const bottomRight = transformCS2Coordinates(zone.maxX, zone.minY);
  
  const canvasTopLeft = normalizedToCanvas(topLeft.x, topLeft.y, canvasWidth, canvasHeight);
  const canvasBottomRight = normalizedToCanvas(bottomRight.x, bottomRight.y, canvasWidth, canvasHeight);
  
  return {
    x: canvasTopLeft.x,
    y: canvasTopLeft.y,
    width: canvasBottomRight.x - canvasTopLeft.x,
    height: canvasBottomRight.y - canvasTopLeft.y
  };
}

/**
 * Check if a point is within a zone (using CS2 world coordinates)
 */
export function isPointInZone(x: number, y: number, zone: Zone): boolean {
  return x >= zone.minX && x <= zone.maxX && y >= zone.minY && y <= zone.maxY;
}

/**
 * Find which zone a player is in (using CS2 world coordinates)
 */
export function findPlayerZone(x: number, y: number, zones: Zone[]): Zone | null {
  return zones.find(zone => isPointInZone(x, y, zone)) || null;
}

/**
 * Assign strategic values based on zone names
 * This maintains the tactical analysis principles from the user preferences
 */
export function getStrategicValue(zoneName: string): number {
  const name = zoneName.toLowerCase();
  // Major chokepoints = 95% (most important)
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

/**
 * Validation function to ensure coordinate consistency across features
 */
export function validateCoordinateConsistency(
  worldX: number, 
  worldY: number, 
  expectedNormalizedX: number, 
  expectedNormalizedY: number,
  tolerance: number = 0.1
): boolean {
  const converted = transformCS2Coordinates(worldX, worldY);
  const deltaX = Math.abs(converted.x - expectedNormalizedX);
  const deltaY = Math.abs(converted.y - expectedNormalizedY);
  
  return deltaX <= tolerance && deltaY <= tolerance;
}