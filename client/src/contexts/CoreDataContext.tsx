/**
 * Core Data Context - Provides preloaded data across all features
 * 
 * This context preloads players and teams data on app mount, enabling:
 * - Instant page navigation (no loading states between pages)
 * - Cross-feature data sharing (Players, Teams, Scout, Match Predictor, Dashboard)
 * - Reduced API calls through shared TanStack Query cache
 * 
 * Data is fetched from precomputed cache endpoints for sub-second responses.
 * Handles cache warmup gracefully with infinite retry during server startup.
 */

import { createContext, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlayerWithPIV, TeamWithTIR } from '@shared/schema';

interface CoreDataContextType {
  players: PlayerWithPIV[] | undefined;
  teams: TeamWithTIR[] | undefined;
  isPlayersLoading: boolean;
  isTeamsLoading: boolean;
  isWarming: boolean;
  isReady: boolean;
  refetchAll: () => void;
}

const CoreDataContext = createContext<CoreDataContextType | null>(null);

export function CoreDataProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [isWarming, setIsWarming] = useState(false);
  
  const playersQuery = useQuery<PlayerWithPIV[]>({
    queryKey: ['players-cached'],
    queryFn: async () => {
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
      console.log(`✅ [CoreDataProvider] Loaded ${data.length} players from cache`);
      return data;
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
  
  const teamsQuery = useQuery<TeamWithTIR[]>({
    queryKey: ['teams-cached'],
    queryFn: async () => {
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
      console.log(`✅ [CoreDataProvider] Loaded ${data.length} teams from cache`);
      return data;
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
  
  useEffect(() => {
    if (playersQuery.data && teamsQuery.data) {
      console.log('🚀 [CoreDataProvider] All data preloaded and ready');
    }
  }, [playersQuery.data, teamsQuery.data]);
  
  const refetchAll = () => {
    queryClient.invalidateQueries({ queryKey: ['players-cached'] });
    queryClient.invalidateQueries({ queryKey: ['teams-cached'] });
  };
  
  const value: CoreDataContextType = {
    players: playersQuery.data,
    teams: teamsQuery.data,
    isPlayersLoading: playersQuery.isLoading || playersQuery.isFetching,
    isTeamsLoading: teamsQuery.isLoading || teamsQuery.isFetching,
    isWarming,
    isReady: !!playersQuery.data && !!teamsQuery.data,
    refetchAll
  };
  
  return (
    <CoreDataContext.Provider value={value}>
      {children}
    </CoreDataContext.Provider>
  );
}

export function useCoreData(): CoreDataContextType {
  const context = useContext(CoreDataContext);
  if (!context) {
    throw new Error('useCoreData must be used within a CoreDataProvider');
  }
  return context;
}
