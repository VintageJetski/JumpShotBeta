import { useDataFilter } from '@/contexts/DataFilterContext';
import { useEvents } from '@/hooks/useEvents';
import { useQuery } from '@tanstack/react-query';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Calendar, Map, Trophy, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

const TIME_RANGES = [
  { value: 'All Time', label: 'All Time' },
  { value: 'Last Month', label: 'Last Month' },
  { value: 'Last 3 Months', label: 'Last 3 Months' },
  { value: 'Last 6 Months', label: 'Last 6 Months' },
  { value: 'Last Year', label: 'Last Year' }
];

// Format date range for display
function formatDateRange(dateRange: { startDate: string; endDate: string } | null | undefined): string {
  if (!dateRange) return '';
  
  // Parse dates as local time to avoid UTC timezone shifts
  // Append 'T00:00:00' to ensure date is treated as local midnight, not UTC
  const start = new Date(dateRange.startDate + 'T00:00:00');
  const end = new Date(dateRange.endDate + 'T00:00:00');
  
  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  
  const formatYear = (date: Date) => {
    return date.toLocaleDateString('en-US', { year: 'numeric' });
  };
  
  // If same day, just show one date
  if (start.toDateString() === end.toDateString()) {
    return `${formatDate(start)}, ${formatYear(start)}`;
  }
  
  // If same year, show month-day range with year at end
  if (start.getFullYear() === end.getFullYear()) {
    return `${formatDate(start)} - ${formatDate(end)}, ${formatYear(end)}`;
  }
  
  // Different years, show full dates
  return `${formatDate(start)}, ${formatYear(start)} - ${formatDate(end)}, ${formatYear(end)}`;
}

// Format event name with cleaner display
function formatEventName(eventName: string, dateRange: { startDate: string; endDate: string } | null | undefined): string {
  // Replace underscores with spaces and clean up
  const cleanName = eventName.replace(/_/g, ' ');
  
  if (!dateRange) {
    return cleanName;
  }
  
  const dateStr = formatDateRange(dateRange);
  return `${cleanName} (${dateStr})`;
}

export function UniversalDataFilter() {
  const { filters, setEventFilter, setTimeRange, setMapFilter, resetFilters } = useDataFilter();
  
  // Fetch available events
  const { data: events = [], isLoading: isLoadingEvents } = useEvents();
  
  // Fetch available maps
  const { data: mapsData, isLoading: isLoadingMaps } = useQuery<{ maps: string[] }>({
    queryKey: ['/api/available-maps']
  });

  const maps = mapsData?.maps || [];

  const isAnyFilterActive = 
    filters.eventFilter !== 'All Events' || 
    filters.timeRange !== 'All Time' || 
    filters.mapFilter !== 'All Maps';

  return (
    <Card className="bg-gray-800/50 border-gray-700 p-4">
      <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center">
        <div className="flex items-center gap-2 text-sm text-gray-400 font-medium min-w-fit">
          <Trophy className="h-4 w-4" />
          Filters:
        </div>
        
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 w-full">
          {/* Event Filter */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500 flex items-center gap-1">
              <Trophy className="h-3 w-3" />
              Event
            </label>
            <Select
              value={filters.eventFilter}
              onValueChange={setEventFilter}
              disabled={isLoadingEvents}
            >
              <SelectTrigger 
                className="bg-gray-900 border-gray-700 h-9"
                data-testid="filter-event"
              >
                <SelectValue placeholder="Select event..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Events">All Events</SelectItem>
                {events.map((event) => (
                  <SelectItem key={event.event_id} value={event.event_name}>
                    {formatEventName(event.event_name, event.dateRange)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Time Range Filter */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500 flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              Time Period
            </label>
            <Select
              value={filters.timeRange}
              onValueChange={setTimeRange}
            >
              <SelectTrigger 
                className="bg-gray-900 border-gray-700 h-9"
                data-testid="filter-timerange"
              >
                <SelectValue placeholder="Select time range..." />
              </SelectTrigger>
              <SelectContent>
                {TIME_RANGES.map((range) => (
                  <SelectItem key={range.value} value={range.value}>
                    {range.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Map Filter */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500 flex items-center gap-1">
              <Map className="h-3 w-3" />
              Map
            </label>
            <Select
              value={filters.mapFilter}
              onValueChange={setMapFilter}
              disabled={isLoadingMaps}
            >
              <SelectTrigger 
                className="bg-gray-900 border-gray-700 h-9"
                data-testid="filter-map"
              >
                <SelectValue placeholder="Select map..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Maps">All Maps</SelectItem>
                {maps.map((map) => (
                  <SelectItem key={map} value={map}>
                    {map.charAt(0).toUpperCase() + map.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Reset Button */}
        {isAnyFilterActive && (
          <Button
            variant="outline"
            size="sm"
            onClick={resetFilters}
            className="bg-gray-900 border-gray-700 hover:bg-gray-800 h-9 min-w-fit"
            data-testid="button-reset-filters"
          >
            <RotateCcw className="h-3 w-3 mr-1" />
            Reset
          </Button>
        )}
      </div>
      
      {/* Active Filters Display */}
      {isAnyFilterActive && (
        <div className="mt-3 pt-3 border-t border-gray-700 flex flex-wrap gap-2 text-xs">
          <span className="text-gray-500">Active:</span>
          {filters.eventFilter !== 'All Events' && (
            <span className="bg-blue-500/20 text-blue-400 px-2 py-1 rounded">
              {(() => {
                const event = events.find(e => e.event_name === filters.eventFilter);
                return event ? formatEventName(event.event_name, event.dateRange) : filters.eventFilter;
              })()}
            </span>
          )}
          {filters.timeRange !== 'All Time' && (
            <span className="bg-green-500/20 text-green-400 px-2 py-1 rounded">
              {filters.timeRange}
            </span>
          )}
          {filters.mapFilter !== 'All Maps' && (
            <span className="bg-purple-500/20 text-purple-400 px-2 py-1 rounded">
              {filters.mapFilter.charAt(0).toUpperCase() + filters.mapFilter.slice(1)}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
