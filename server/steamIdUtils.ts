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
      // Parse scientific notation manually to avoid precision loss with BigInt
      try {
        const [mantissaStr, exponentStr] = steamId.toLowerCase().split('e');
        const exponent = parseInt(exponentStr, 10);
        
        // Split mantissa into integer and fractional parts
        const [intPart, fracPart = ''] = mantissaStr.split('.');
        const allDigits = intPart + fracPart;
        const decimalPlaces = fracPart.length;
        
        // Calculate actual exponent after accounting for decimal point
        const actualExp = exponent - decimalPlaces;
        
        if (actualExp >= 0) {
          // Positive exponent: append zeros to make it a full integer
          return allDigits + '0'.repeat(actualExp);
        } else {
          // Negative exponent: would create decimal (Steam IDs shouldn't have this)
          // Truncate fractional part
          const absExp = Math.abs(actualExp);
          if (absExp >= allDigits.length) {
            return '0';
          }
          return allDigits.slice(0, allDigits.length - absExp);
        }
      } catch (e) {
        console.error(`⚠️ Failed to parse scientific notation for steamId: ${steamId}`, e);
        return '';
      }
    }
    return steamId;
  }
  
  // If it's a bigint, convert directly to string (no precision loss)
  if (typeof steamId === 'bigint') {
    return steamId.toString();
  }
  
  // If it's a number, convert to BigInt to preserve precision for large integers
  if (typeof steamId === 'number') {
    try {
      // BigInt only works with integers, so floor it first
      return BigInt(Math.floor(steamId)).toString();
    } catch (e) {
      // If BigInt fails, fall back to string conversion
      console.error(`⚠️ Failed to convert number to BigInt for steamId: ${steamId}`, e);
      return String(steamId);
    }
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
