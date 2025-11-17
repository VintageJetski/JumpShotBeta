import { useQuery } from '@tanstack/react-query';

export interface Event {
  event_id: number;
  event_name: string;
  dateRange?: {
    startDate: string;
    endDate: string;
  } | null;
}

export function useEvents() {
  return useQuery<Event[]>({
    queryKey: ['/api/events'],
    queryFn: async () => {
      const response = await fetch('/api/events');
      
      if (!response.ok) {
        throw new Error(`Failed to fetch events: ${response.statusText}`);
      }
      
      const events = await response.json();
      
      if (!Array.isArray(events)) {
        console.error('Expected array of events but got:', typeof events);
        throw new Error('Invalid data format: expected array of events');
      }
      
      console.log(`✅ Fetched ${events.length} events from API`);
      return events;
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
