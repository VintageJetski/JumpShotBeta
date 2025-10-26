/**
 * Steam ID Utilities
 * 
 * Prevents JavaScript from converting large Steam ID numbers to scientific notation
 * which causes PostgreSQL bigint parsing errors in production.
 */

/**
 * Safely converts a steamId to a string, preventing scientific notation.
 * 
 * Steam IDs are 64-bit integers (e.g., 76561198012345678) that JavaScript
 * may convert to scientific notation (e.g., "7.65612E+16") during serialization.
 * This causes PostgreSQL errors: "invalid input syntax for type bigint"
 * 
 * @param steamId - Steam ID from database (can be string, number, or bigint)
 * @returns String representation of the steam ID without scientific notation
 */
export function safeSteamId(steamId: string | number | bigint | undefined | null): string {
  if (steamId === undefined || steamId === null || steamId === '') {
    return '';
  }
  
  // If already a string, ensure it's not in scientific notation
  if (typeof steamId === 'string') {
    // Check if it's in scientific notation (contains 'e' or 'E')
    if (steamId.toLowerCase().includes('e')) {
      // Convert scientific notation string to regular number string
      // This handles cases where the value was serialized to scientific notation
      const num = Number(steamId);
      if (isNaN(num)) {
        console.error(`⚠️ Invalid steamId value: ${steamId}`);
        return '';
      }
      return num.toFixed(0); // Convert to integer string without decimals
    }
    return steamId;
  }
  
  // If it's a number or bigint, convert it to string carefully
  if (typeof steamId === 'number' || typeof steamId === 'bigint') {
    // For large numbers, use toFixed(0) to avoid scientific notation
    if (typeof steamId === 'number' && steamId > 1e15) {
      return steamId.toFixed(0);
    }
    return String(steamId);
  }
  
  // Fallback: convert to string
  return String(steamId);
}

/**
 * Safely converts an array of steamIds to strings
 * @param steamIds - Array of steam IDs
 * @returns Array of string steam IDs, filtered for valid values
 */
export function safeSteamIdArray(steamIds: (string | number | bigint | undefined | null)[]): string[] {
  return steamIds
    .map(id => safeSteamId(id))
    .filter(id => id && id !== '' && id !== 'undefined' && id !== 'null');
}
