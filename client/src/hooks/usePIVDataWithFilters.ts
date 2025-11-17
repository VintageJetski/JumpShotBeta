import { UseQueryResult } from '@tanstack/react-query';
import { useDataFilter } from '@/contexts/DataFilterContext';
import { usePIVData } from './usePIVData';

interface UsePIVDataWithFiltersOptions<T> {
  endpoint: string;
  queryKeySuffix?: string;
  enabled?: boolean;
}

/**
 * Wrapper hook that automatically applies filters from DataFilterContext
 * to usePIVData. Used in Teams and Players features for filtered data fetching.
 * 
 * @param options - Configuration for the data fetch
 * @returns UseQueryResult with the requested data filtered by context
 * 
 * @example
 * // Inside a component wrapped with DataFilterProvider
 * const { data: teams } = usePIVDataWithFilters<TeamWithTIR[]>({
 *   endpoint: '/api/enhanced/teams',
 *   queryKeySuffix: 'with-filters'
 * });
 * // Data will be automatically filtered by eventFilter, timeRange, and mapFilter from context
 */
export function usePIVDataWithFilters<T>({
  endpoint,
  queryKeySuffix = 'with-filters',
  enabled = true
}: UsePIVDataWithFiltersOptions<T>): UseQueryResult<T> {
  const { filters } = useDataFilter();
  
  return usePIVData<T>({
    endpoint,
    queryKeySuffix,
    eventFilter: filters.eventFilter,
    timeRange: filters.timeRange,
    mapFilter: filters.mapFilter,
    enabled
  });
}
