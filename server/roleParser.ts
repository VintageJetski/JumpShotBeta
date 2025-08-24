import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { PlayerRole } from '@shared/schema';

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
      throw new Error(`Unknown role: ${normalizedRole}. Role must be one of: AWP, Lurker, Spacetaker, Support, Anchor, Rotator`);
  }
}

/**
 * Load player roles from the CSV file in attached_assets
 */
export async function loadPlayerRoles(): Promise<Map<string, PlayerRoleInfo>> {
  const filePath = path.join(process.cwd(), 'attached_assets', 'CS2dkbasics - Teams and roles_1754400004221.csv');
  const playerRoles = await parsePlayerRolesFromCSV(filePath);
  
  // Create a map with player name as key for easy lookup
  const playerRoleMap = new Map<string, PlayerRoleInfo>();
  playerRoles.forEach(role => {
    // Remove any parenthetical additions to player names for better matching
    const cleanName = role.player.replace(/\s*\([^)]*\)\s*/g, '').trim();
    playerRoleMap.set(cleanName, role);
  });
  
  return playerRoleMap;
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
  for (const [key, roleInfo] of roleMap.entries()) {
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