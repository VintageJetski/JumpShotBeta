import type { PlayerWithPIV } from '@/types/players';
import { usePIVData } from './usePIVData';

/**
 * Custom hook that fetches player data with PIV calculations using current weights.
 * Uses shared usePIVData hook to ensure consistent POST-with-weights pattern.
 * 
 * @param roleFilter - (Currently unused, kept for API compatibility)
 * @param eventFilter - Filter by event name (defaults to 'All Events')
 */
export function usePIVPlayers(roleFilter?: string, eventFilter?: string) {
  return usePIVData<PlayerWithPIV[]>({
    endpoint: '/api/players',
    queryKeySuffix: 'with-piv-v2',
    eventFilter: eventFilter || 'All Events'
  });
}