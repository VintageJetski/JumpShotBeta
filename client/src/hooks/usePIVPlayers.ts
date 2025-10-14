import { useQuery } from '@tanstack/react-query';
import type { PlayerWithPIV } from '@/types/players';

interface PIVWeightings {
  formulaWeights: {
    rcsWeight: number;
    basicScoreWeight: number;
    icfMultiplier: number;
    scAdditive: number;
    osmMultiplier: number;
    roleSpecificWeights?: any;
  };
  componentWeights: Record<string, any>;
}

/**
 * Custom hook that fetches PIV component weights and then loads player data
 * This ensures the frontend always sends component weights to avoid fallbacks
 */
export function usePIVPlayers(roleFilter?: string, eventFilter?: string) {
  return useQuery<PlayerWithPIV[]>({
    queryKey: ["/api/players-with-piv", eventFilter, "v2"], // v2 to invalidate old cache
    queryFn: async () => {
      console.log('🎯 Fetching PIV weightings first...');
      
      // Step 1: Fetch PIV component weights
      const pivResponse = await fetch('/api/piv-weightings');
      if (!pivResponse.ok) {
        throw new Error(`PIV weightings fetch failed: ${pivResponse.statusText}`);
      }
      
      const pivWeightings: PIVWeightings = await pivResponse.json();
      console.log('✅ PIV weightings loaded:', Object.keys(pivWeightings.componentWeights).length, 'components');
      
      // Step 2: Call players API with component weights and event filter via POST
      const requestBody = {
        components: pivWeightings.componentWeights,
        weights: pivWeightings.formulaWeights,
        eventFilter: eventFilter || 'All Events'
      };
      
      console.log('🚀 Fetching players with PIV weights via POST...');
      console.log('📋 Component count:', Object.keys(pivWeightings.componentWeights).length);
      
      const playersResponse = await fetch('/api/players', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      
      // Handle 202 "still loading" response
      if (playersResponse.status === 202) {
        const statusData = await playersResponse.json().catch(() => ({}));
        throw new Error(`Data still loading: ${statusData.message || 'Please wait...'}`);
      }
      
      if (!playersResponse.ok) {
        const errorData = await playersResponse.json().catch(() => ({}));
        throw new Error(`Players API failed: ${playersResponse.status} - ${errorData.message || playersResponse.statusText}`);
      }
      
      const playersData = await playersResponse.json();
      console.log('✅ Players loaded:', Array.isArray(playersData) ? `${playersData.length} players` : typeof playersData);
      
      // Ensure we always return an array
      if (!Array.isArray(playersData)) {
        console.error('⚠️ Expected array but got:', typeof playersData, playersData);
        throw new Error('Invalid data format: expected array of players');
      }
      
      return playersData;
    },
    staleTime: 30 * 1000, // 30 seconds - refetch if data is older than 30s to pick up weight changes
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnWindowFocus: true, // Refetch when user returns to tab to get latest PIV values
    refetchInterval: false, // Disable automatic polling
    retry: 3, // Retry 3 times for 202 "still loading" responses
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 5000) // Exponential backoff: 1s, 2s, 4s
  });
}