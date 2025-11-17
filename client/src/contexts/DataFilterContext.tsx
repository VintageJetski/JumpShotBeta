import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export interface DataFilters {
  eventFilter: string;
  timeRange: string;
  mapFilter: string;
}

interface DataFilterContextType {
  filters: DataFilters;
  setEventFilter: (event: string) => void;
  setTimeRange: (range: string) => void;
  setMapFilter: (map: string) => void;
  resetFilters: () => void;
}

const DataFilterContext = createContext<DataFilterContextType | undefined>(undefined);

const DEFAULT_FILTERS: DataFilters = {
  eventFilter: 'All Events',
  timeRange: 'All Time',
  mapFilter: 'All Maps'
};

interface DataFilterProviderProps {
  children: ReactNode;
  storageKey?: string;
}

export function DataFilterProvider({ children, storageKey = 'cs2-analytics-data-filters' }: DataFilterProviderProps) {
  const [filters, setFilters] = useState<DataFilters>(() => {
    // Load from localStorage on mount
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.error('Failed to parse stored filters:', e);
        return DEFAULT_FILTERS;
      }
    }
    return DEFAULT_FILTERS;
  });

  // Sync to localStorage whenever filters change
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(filters));
  }, [filters, storageKey]);

  const setEventFilter = (event: string) => {
    setFilters(prev => ({ ...prev, eventFilter: event }));
  };

  const setTimeRange = (range: string) => {
    setFilters(prev => ({ ...prev, timeRange: range }));
  };

  const setMapFilter = (map: string) => {
    setFilters(prev => ({ ...prev, mapFilter: map }));
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  return (
    <DataFilterContext.Provider
      value={{
        filters,
        setEventFilter,
        setTimeRange,
        setMapFilter,
        resetFilters
      }}
    >
      {children}
    </DataFilterContext.Provider>
  );
}

export function useDataFilter() {
  const context = useContext(DataFilterContext);
  if (!context) {
    throw new Error('useDataFilter must be used within a DataFilterProvider');
  }
  return context;
}
