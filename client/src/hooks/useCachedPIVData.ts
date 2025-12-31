/**
 * Optimized PIV Data Hook - Uses cached endpoints when possible
 * 
 * This hook provides smart data fetching:
 * - Uses precomputed cache for default filters (All Events, All Time) - instant response
 * - Falls back to on-demand calculation for custom filters
 * - Handles cache warmup gracefully with automatic polling
 * 
 * This enables sub-second load times for most page views while maintaining
 * full filter functionality.
 */

import { useQuery, UseQueryResult } from '@tanstack/react-query';
import type { PlayerWithPIV, TeamWithTIR } from '@shared/schema';
import { useState, useCallback, useContext, useEffect } from 'react';

// Import DataFilterContext directly - it should always be available
import { DataFilterContext } from '@/contexts/DataFilterContext';

/**
 * Safe hook to access DataFilterContext
 * Always calls useContext (respecting Rules of Hooks) but returns null
 * if the context value indicates we're outside the provider
 */
function useDataFilterSafe(): { filters: { eventFilter: string; timeRange: string } } | null {
  // Always call useContext unconditionally (Rules of Hooks)
  const context = useContext(DataFilterContext);
  
  // Return null if context is undefined (outside provider) or missing filters
  if (!context || !context.filters) {
    return null;
  }
  
  return context;
}

/**
 * Check if current filters are default (can use cached data)
 */
function isDefaultFilters(eventFilter: string, timeRange: string): boolean {
  return (eventFilter === 'All Events' || !eventFilter) && 
         (timeRange === 'All Time' || !timeRange);
}

interface CacheErrorInfo {
  lastError: string | null;
  isInitializing: boolean;
  initializationAttempts: number;
}

interface CachedHookOptions {
  // If true, always use cache regardless of DataFilterContext
  alwaysUseCache?: boolean;
}

/**
 * Fetch players data - uses cache for default filters
 * Automatically polls during cache warmup
 * 
 * @param options.alwaysUseCache - If true, bypasses DataFilterContext and always uses cached data
 */
export function useCachedPlayers(options: CachedHookOptions = {}): UseQueryResult<PlayerWithPIV[]> & { 
  isWarming: boolean; 
  cacheError: string | null;
  forceRefresh: () => Promise<void>;
} {
  // Get filters from context if available, otherwise use defaults
  const filterContext = useDataFilterSafe();
  const filters = filterContext?.filters || { eventFilter: 'All Events', timeRange: 'All Time' };
  const useCache = options.alwaysUseCache || isDefaultFilters(filters.eventFilter, filters.timeRange);
  const [isWarming, setIsWarming] = useState(false);
  const [cacheError, setCacheError] = useState<string | null>(null);
  
  const query = useQuery<PlayerWithPIV[]>({
    queryKey: useCache 
      ? ['players-cached']
      : ['/api/players', 'with-weights', filters.eventFilter, filters.timeRange],
    // Poll every 3 seconds while warming (data not yet available)
    refetchInterval: isWarming ? 3000 : false,
    queryFn: async () => {
      if (useCache) {
        const response = await fetch('/api/players-cached');
        
        if (response.status === 202) {
          setIsWarming(true);
          
          // Defensive JSON parsing - handle cases where response might not be valid JSON
          let data: { message?: string; lastError?: string; isInitializing?: boolean } = {};
          try {
            data = await response.json();
          } catch (parseError) {
            console.warn('[useCachedPlayers] Failed to parse 202 response as JSON');
            data = { message: 'Cache warming up, please wait...' };
          }
          
          // Check if this is a persistent failure
          if (data.lastError && !data.isInitializing) {
            setCacheError(data.lastError);
          }
          
          const warmupError = new Error(data.message || 'Cache warming up, please wait...');
          (warmupError as any).isWarmup = true;
          (warmupError as any).lastError = data.lastError;
          throw warmupError;
        }
        
        setIsWarming(false);
        setCacheError(null);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch cached players: ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log(`✅ [useCachedPlayers] Loaded ${data.length} players from CACHE`);
        return data;
      } else {
        console.log(`🔄 [useCachedPlayers] Using on-demand calculation (filters: ${filters.eventFilter}, ${filters.timeRange})`);
        
        const pivResponse = await fetch('/api/piv-weightings');
        if (!pivResponse.ok) {
          throw new Error('Failed to fetch PIV weightings');
        }
        const pivWeightings = await pivResponse.json();
        
        const dataResponse = await fetch('/api/players', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            components: pivWeightings.componentWeights,
            weights: pivWeightings.formulaWeights,
            eventFilter: filters.eventFilter,
            timeRange: filters.timeRange
          })
        });
        
        if (dataResponse.status === 202) {
          setIsWarming(true);
          const warmupError = new Error('Data still loading, please wait...');
          (warmupError as any).isWarmup = true;
          throw warmupError;
        }
        
        setIsWarming(false);
        
        if (!dataResponse.ok) {
          throw new Error(`Failed to fetch players: ${dataResponse.statusText}`);
        }
        
        const data = await dataResponse.json();
        console.log(`✅ [useCachedPlayers] Loaded ${data.length} players from ON-DEMAND calculation`);
        return data;
      }
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: 'always' as const,
    retry: (failureCount, error) => {
      if ((error as any).isWarmup) {
        // Limit retries if there's a persistent error
        if ((error as any).lastError && failureCount > 20) {
          return false;
        }
        return true;
      }
      return failureCount < 3;
    },
    retryDelay: (attemptIndex, error) => {
      if ((error as any).isWarmup) {
        // Slower retries if there's a persistent error
        if ((error as any).lastError) {
          return Math.min(5000 + (attemptIndex * 2000), 30000);
        }
        return Math.min(2000 + (attemptIndex * 1000), 5000);
      }
      return Math.min(1000 * 2 ** attemptIndex, 10000);
    }
  });
  
  // Sync isWarming state with query success state
  // When query succeeds (has data), clear warming state (which stops polling)
  useEffect(() => {
    if (query.isSuccess && query.data && query.data.length > 0) {
      setIsWarming(false);
      setCacheError(null);
    }
  }, [query.isSuccess, query.data]);
  
  const forceRefresh = useCallback(async () => {
    console.log('🔧 [useCachedPlayers] Force refresh requested...');
    setCacheError(null);
    setIsWarming(true);
    
    try {
      const response = await fetch('/api/precomputed-cache/force-init', { method: 'POST' });
      const data = await response.json();
      
      if (data.success) {
        console.log('✅ [useCachedPlayers] Force refresh successful, refetching...');
        query.refetch();
      } else {
        console.error('❌ [useCachedPlayers] Force refresh failed:', data.error);
        setCacheError(data.error || 'Force refresh failed');
      }
    } catch (error) {
      console.error('❌ [useCachedPlayers] Force refresh error:', error);
      setCacheError(error instanceof Error ? error.message : String(error));
    }
  }, [query]);
  
  return { ...query, isWarming, cacheError, forceRefresh };
}

/**
 * Fetch teams data - uses cache for default filters
 * Automatically polls during cache warmup
 * 
 * @param options.alwaysUseCache - If true, bypasses DataFilterContext and always uses cached data
 */
export function useCachedTeams(options: CachedHookOptions = {}): UseQueryResult<TeamWithTIR[]> & { isWarming: boolean } {
  // Get filters from context if available, otherwise use defaults
  const filterContext = useDataFilterSafe();
  const filters = filterContext?.filters || { eventFilter: 'All Events', timeRange: 'All Time' };
  const useCache = options.alwaysUseCache || isDefaultFilters(filters.eventFilter, filters.timeRange);
  const [isWarming, setIsWarming] = useState(false);
  
  const query = useQuery<TeamWithTIR[]>({
    queryKey: useCache 
      ? ['teams-cached']
      : ['/api/enhanced/teams', 'with-weights', filters.eventFilter, filters.timeRange],
    // Poll every 3 seconds while warming (data not yet available)
    refetchInterval: isWarming ? 3000 : false,
    queryFn: async () => {
      if (useCache) {
        const response = await fetch('/api/teams-cached');
        
        if (response.status === 202) {
          setIsWarming(true);
          const warmupError = new Error('Cache warming up, please wait...');
          (warmupError as any).isWarmup = true;
          throw warmupError;
        }
        
        setIsWarming(false);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch cached teams: ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log(`✅ [useCachedTeams] Loaded ${data.length} teams from CACHE`);
        return data;
      } else {
        console.log(`🔄 [useCachedTeams] Using on-demand calculation (filters: ${filters.eventFilter}, ${filters.timeRange})`);
        
        const pivResponse = await fetch('/api/piv-weightings');
        if (!pivResponse.ok) {
          throw new Error('Failed to fetch PIV weightings');
        }
        const pivWeightings = await pivResponse.json();
        
        const dataResponse = await fetch('/api/enhanced/teams', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            components: pivWeightings.componentWeights,
            weights: pivWeightings.formulaWeights,
            eventFilter: filters.eventFilter,
            timeRange: filters.timeRange
          })
        });
        
        if (dataResponse.status === 202) {
          setIsWarming(true);
          const warmupError = new Error('Data still loading, please wait...');
          (warmupError as any).isWarmup = true;
          throw warmupError;
        }
        
        setIsWarming(false);
        
        if (!dataResponse.ok) {
          throw new Error(`Failed to fetch teams: ${dataResponse.statusText}`);
        }
        
        const data = await dataResponse.json();
        console.log(`✅ [useCachedTeams] Loaded ${data.length} teams from ON-DEMAND calculation`);
        return data;
      }
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: 'always' as const,
    retry: (failureCount, error) => {
      if ((error as any).isWarmup) {
        return true;
      }
      return failureCount < 3;
    },
    retryDelay: (attemptIndex, error) => {
      if ((error as any).isWarmup) {
        return Math.min(2000 + (attemptIndex * 1000), 5000);
      }
      return Math.min(1000 * 2 ** attemptIndex, 10000);
    }
  });
  
  // Sync isWarming state with query success state
  // When query succeeds (has data), clear warming state
  useEffect(() => {
    if (query.isSuccess && query.data && query.data.length > 0) {
      setIsWarming(false);
    }
  }, [query.isSuccess, query.data]);
  
  return { ...query, isWarming };
}
