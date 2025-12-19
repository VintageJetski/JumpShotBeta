import { useQuery, UseQueryResult } from '@tanstack/react-query';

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

interface UsePIVDataOptions<T> {
  endpoint: string;
  queryKeySuffix?: string;
  eventFilter?: string;
  timeRange?: string;
  enabled?: boolean;
}

/**
 * Shared hook for fetching PIV-dependent data across all features.
 * Ensures consistent POST-with-weights pattern for Players, Teams, Scout, Match Predictor, and Dashboard.
 * 
 * @param options - Configuration for the data fetch
 * @returns UseQueryResult with the requested data
 * 
 * @example
 * // Fetch players data
 * const { data: players } = usePIVData<PlayerWithPIV[]>({
 *   endpoint: '/api/players',
 *   queryKeySuffix: 'with-piv',
 *   eventFilter: 'IEM Katowice 2024'
 * });
 * 
 * @example
 * // Fetch teams data
 * const { data: teams } = usePIVData<TeamWithCurrentData[]>({
 *   endpoint: '/api/enhanced/teams',
 *   queryKeySuffix: 'with-weights',
 *   eventFilter: 'All Events'
 * });
 */
export function usePIVData<T>({
  endpoint,
  queryKeySuffix = 'with-weights',
  eventFilter = 'All Events',
  timeRange = 'All Time',
  enabled = true
}: UsePIVDataOptions<T>): UseQueryResult<T> {
  return useQuery<T>({
    queryKey: [endpoint, queryKeySuffix, eventFilter, timeRange],
    queryFn: async () => {
      console.log(`🎯 [usePIVData] Fetching PIV weightings for ${endpoint}...`);
      
      // Step 1: Fetch current PIV component weights from database
      const pivResponse = await fetch('/api/piv-weightings');
      if (!pivResponse.ok) {
        throw new Error(`PIV weightings fetch failed: ${pivResponse.statusText}`);
      }
      
      const pivWeightings: PIVWeightings = await pivResponse.json();
      console.log(`✅ [usePIVData] PIV weightings loaded: ${Object.keys(pivWeightings.componentWeights).length} components`);
      
      // Step 2: POST to endpoint with component weights and filters
      const requestBody = {
        components: pivWeightings.componentWeights,
        weights: pivWeightings.formulaWeights,
        eventFilter,
        timeRange
      };
      
      console.log(`🚀 [usePIVData] Fetching data from ${endpoint} via POST with weights...`);
      console.log(`📋 [usePIVData] Filters: Event=${eventFilter}, Time=${timeRange}`);
      
      const dataResponse = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      
      // Handle 202 "still loading" response
      if (dataResponse.status === 202) {
        const statusData = await dataResponse.json().catch(() => ({}));
        throw new Error(`Data still loading: ${statusData.message || 'Please wait...'}`);
      }
      
      if (!dataResponse.ok) {
        const errorData = await dataResponse.json().catch(() => ({}));
        throw new Error(`${endpoint} failed: ${dataResponse.status} - ${errorData.message || dataResponse.statusText}`);
      }
      
      const data = await dataResponse.json();
      console.log(`✅ [usePIVData] Data loaded from ${endpoint}:`, Array.isArray(data) ? `${data.length} items` : typeof data);
      
      return data;
    },
    enabled,
    staleTime: 5 * 60 * 1000, // 5 minutes - data stays fresh longer for performance
    gcTime: 30 * 60 * 1000, // 30 minutes - keep in cache for longer
    refetchOnWindowFocus: false, // Don't refetch on tab focus - use cached data
    refetchOnMount: false, // Don't refetch when components mount - use cached data
    refetchInterval: false, // Disable automatic polling
    retry: 3, // Retry 3 times for 202 "still loading" responses
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 5000) // Exponential backoff: 1s, 2s, 4s
  });
}
