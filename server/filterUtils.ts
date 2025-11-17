/**
 * Utility functions for converting filter values to database queries
 */

export interface DateRange {
  startDate: string | null;
  endDate: string | null;
}

/**
 * Convert time range filter to date range for database queries
 * @param timeRange - User-friendly time range label
 * @returns DateRange object with ISO date strings
 */
export function timeRangeToDateRange(timeRange?: string): DateRange {
  if (!timeRange || timeRange === 'All Time') {
    return { startDate: null, endDate: null };
  }

  const now = new Date();
  let startDate: Date;

  switch (timeRange) {
    case 'Last Month':
      startDate = new Date(now);
      startDate.setMonth(now.getMonth() - 1);
      break;
    
    case 'Last 3 Months':
      startDate = new Date(now);
      startDate.setMonth(now.getMonth() - 3);
      break;
    
    case 'Last 6 Months':
      startDate = new Date(now);
      startDate.setMonth(now.getMonth() - 6);
      break;
    
    case 'Last Year':
      startDate = new Date(now);
      startDate.setFullYear(now.getFullYear() - 1);
      break;
    
    default:
      console.warn(`Unknown time range: ${timeRange}, defaulting to All Time`);
      return { startDate: null, endDate: null };
  }

  return {
    startDate: startDate.toISOString(),
    endDate: now.toISOString()
  };
}

/**
 * Normalize map name for database queries
 * @param mapFilter - Map name from filter (e.g., "Mirage", "All Maps")
 * @returns Lowercase map name or null for "All Maps"
 */
export function normalizeMapFilter(mapFilter?: string): string | null {
  if (!mapFilter || mapFilter === 'All Maps') {
    return null;
  }
  
  return mapFilter.toLowerCase();
}
