import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { PlayerRole, managedPlayers } from '@shared/schema';
import { db } from './db';
import { eq } from 'drizzle-orm';

/**
 * Interface for player role data from CSV
 */
export interface PlayerRoleInfo {
  team: string;
  previousTeam?: string;
  player: string;
  isIGL: boolean;
  tRole: PlayerRole;
  ctRole: PlayerRole;
}

/**
 * Parse the roles CSV file and return player role information
 */
export async function parsePlayerRolesFromCSV(filePath: string): Promise<PlayerRoleInfo[]> {
  try {
    const fileContent = await fs.promises.readFile(filePath, 'utf-8');
    const records = parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    const playerRoles: PlayerRoleInfo[] = [];

    for (const record of records) {
      if (!record.Player || !record.Team) continue;

      const roleInfo: PlayerRoleInfo = {
        team: record.Team.trim(),
        previousTeam: record['Previous team'] ? record['Previous team'].trim() : undefined,
        player: record.Player.trim(),
        isIGL: record['In-Game Leader?'] === 'Yes',
        tRole: mapToPlayerRole(record['T Role']),
        ctRole: mapToPlayerRole(record['CT Role']),
      };

      playerRoles.push(roleInfo);
    }

    return playerRoles;
  } catch (error) {
    console.error('Error parsing player roles CSV:', error);
    return [];
  }
}

/**
 * Convert role string from CSV to PlayerRole enum
 */
function mapToPlayerRole(roleString: string): PlayerRole {
  const normalizedRole = roleString.trim();
  
  // Map CSV role names to our PlayerRole enum
  switch (normalizedRole) {
    case 'AWP':
      return PlayerRole.AWP;
    case 'Lurker':
      return PlayerRole.Lurker;
    case 'Spacetaker':
      return PlayerRole.Spacetaker;
    case 'Support':
      return PlayerRole.Support;
    case 'Anchor':
      return PlayerRole.Anchor;
    case 'Rotator':
      return PlayerRole.Rotator;
    default:
      console.warn(`Unknown role: ${normalizedRole}, defaulting to Support`);
      return PlayerRole.Support;
  }
}

/**
 * Load player roles from the Teams & Players management table (PostgreSQL)
 */
export async function loadPlayerRoles(): Promise<Map<string, PlayerRoleInfo>> {
  try {
    console.log('🔄 Loading role assignments from Teams & Players (managed_players table)...');
    
    // Query the managed_players table
    const managedPlayersData = await db.select().from(managedPlayers).where(eq(managedPlayers.isActive, true));
    
    // Create a map with player name as key for easy lookup
    const playerRoleMap = new Map<string, PlayerRoleInfo>();
    
    managedPlayersData.forEach(player => {
      const roleInfo: PlayerRoleInfo = {
        team: player.team,
        player: player.name,
        isIGL: player.igl,
        tRole: mapToPlayerRole(player.tRole),
        ctRole: mapToPlayerRole(player.ctRole),
      };
      
      // Use exact DB name as primary key to prevent collisions
      const primaryKey = player.name.trim();
      playerRoleMap.set(primaryKey, roleInfo);
      
      // Add alias key for cleaned name (removing parentheses) for backward compatibility
      const cleanName = player.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
      if (cleanName !== primaryKey) {
        if (playerRoleMap.has(cleanName)) {
          console.warn(`🔴 NAME COLLISION: "${cleanName}" already exists for player "${playerRoleMap.get(cleanName)?.player}", skipping alias for "${player.name}"`);
        } else {
          playerRoleMap.set(cleanName, roleInfo);
        }
      }
    });
    
    console.log(`👥 Loaded ${playerRoleMap.size} role assignments from Teams & Players feature`);
    return playerRoleMap;
    
  } catch (error) {
    console.error('❌ Error loading from Teams & Players table, falling back to CSV:', error);
    
    // Fallback to CSV if database query fails
    const filePath = path.join(process.cwd(), 'attached_assets', 'CS2dkbasics - Teams and roles_1754400004221.csv');
    const playerRoles = await parsePlayerRolesFromCSV(filePath);
    
    const playerRoleMap = new Map<string, PlayerRoleInfo>();
    playerRoles.forEach(role => {
      const cleanName = role.player.replace(/\s*\([^)]*\)\s*/g, '').trim();
      playerRoleMap.set(cleanName, role);
    });
    
    console.log(`🔄 Fallback: Loaded ${playerRoleMap.size} role assignments from CSV`);
    return playerRoleMap;
  }
}

/**
 * Find role info for a player by fuzzy matching names
 */
export function findPlayerRoleInfo(playerName: string, roleMap: Map<string, PlayerRoleInfo>): PlayerRoleInfo | undefined {
  // Debug logging for specific problem case
  const isDebugPlayer = playerName === "SH1R0";
  
  if (isDebugPlayer) {
    console.log(`DEBUG findPlayerRoleInfo: Looking for "${playerName}"`);
  }
  
  // First, try exact match
  const cleanName = playerName.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (roleMap.has(cleanName)) {
    if (isDebugPlayer) console.log(`DEBUG: Found exact match with cleanName "${cleanName}"`);
    return roleMap.get(cleanName);
  }
  
  // Try lowercase comparison
  const lowerName = cleanName.toLowerCase();
  const keys = Array.from(roleMap.keys());
  
  for (const key of keys) {
    if (key.toLowerCase() === lowerName) {
      if (isDebugPlayer) console.log(`DEBUG: Found lowercase match with key "${key}"`);
      return roleMap.get(key);
    }
  }
  
  // Check if player name matches content inside parentheses
  // For cases like "SH1R0" matching "sh1ro (SH1R0)"
  for (const [key, roleInfo] of Array.from(roleMap.entries())) {
    const originalPlayer = roleInfo.player;
    
    // Extract content from parentheses
    const parenthesesMatch = originalPlayer.match(/\(([^)]+)\)/);
    if (parenthesesMatch) {
      const parenthesesContent = parenthesesMatch[1].trim();
      if (isDebugPlayer) {
        console.log(`DEBUG: Checking parentheses "${parenthesesContent}" vs "${playerName}"`);
      }
      if (parenthesesContent === playerName || parenthesesContent.toLowerCase() === lowerName) {
        if (isDebugPlayer) console.log(`DEBUG: MATCH FOUND in parentheses!`);
        return roleInfo;
      }
    }
    
    // Check if the player name (without parentheses) matches
    const cleanOriginal = originalPlayer.replace(/\s*\([^)]*\)\s*/g, '').trim().toLowerCase();
    if (cleanOriginal === lowerName) {
      if (isDebugPlayer) console.log(`DEBUG: Found cleanOriginal match "${cleanOriginal}"`);
      return roleInfo;
    }
    
    // Check if the provided name matches the key
    if (key.toLowerCase() === lowerName) {
      if (isDebugPlayer) console.log(`DEBUG: Found key match "${key}"`);
      return roleInfo;
    }
  }
  
  if (isDebugPlayer) {
    console.log(`DEBUG: No match found for "${playerName}"`);
  }
  
  // No match found
  return undefined;
}