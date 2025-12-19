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
import { useDataFilter } from '@/contexts/DataFilterContext';
import { useState, useCallback } from 'react';

/**
 * Check if current filters are default (can use cached data)
 */
function isDefaultFilters(eventFilter: string, timeRange: string): boolean {
  return (eventFilter === 'All Events' || !eventFilter) && 
         (timeRange === 'All Time' || !timeRange);
}

/**
 * Fetch players data - uses cache for default filters
 * Automatically polls during cache warmup
 */
export function useCachedPlayers(): UseQueryResult<PlayerWithPIV[]> & { isWarming: boolean } {
  const { filters } = useDataFilter();
  const useCache = isDefaultFilters(filters.eventFilter, filters.timeRange);
  const [isWarming, setIsWarming] = useState(false);
  
  const query = useQuery<PlayerWithPIV[]>({
    queryKey: useCache 
      ? ['players-cached']
      : ['/api/players', 'with-weights', filters.eventFilter, filters.timeRange],
    queryFn: async () => {
      if (useCache) {
        const response = await fetch('/api/players-cached');
        
        if (response.status === 202) {
          setIsWarming(true);
          const warmupError = new Error('Cache warming up, please wait...');
          (warmupError as any).isWarmup = true;
          throw warmupError;
        }
        
        setIsWarming(false);
        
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
  
  return { ...query, isWarming };
}

/**
 * Fetch teams data - uses cache for default filters
 * Automatically polls during cache warmup
 */
export function useCachedTeams(): UseQueryResult<TeamWithTIR[]> & { isWarming: boolean } {
  const { filters } = useDataFilter();
  const useCache = isDefaultFilters(filters.eventFilter, filters.timeRange);
  const [isWarming, setIsWarming] = useState(false);
  
  const query = useQuery<TeamWithTIR[]>({
    queryKey: useCache 
      ? ['teams-cached']
      : ['/api/enhanced/teams', 'with-weights', filters.eventFilter, filters.timeRange],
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
  
  return { ...query, isWarming };
}
