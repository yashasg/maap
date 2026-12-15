import { toUniversalEventPropertyParams } from '@/app/(main)/boards/widgets/eventFilters';
import type { EventFilterSpec, ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export function useWebsiteEventsSeriesQuery(
  websiteId: string,
  params?: {
    limit?: number;
    eventNames?: string[];
    filters?: EventFilterSpec[];
    groupByProperty?: string;
  },
  options?: ReactQueryOptions,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const filters = useFilterParameters();
  const { limit, eventNames, filters: eventFilters, groupByProperty } = params ?? {};
  const query = {
    startAt,
    endAt,
    unit,
    timezone,
    ...(limit ? { limit } : {}),
    ...(groupByProperty ? { groupByProperty } : {}),
    ...toUniversalEventPropertyParams(eventFilters, filters, eventNames?.join(',')),
  };

  return useQuery({
    queryKey: ['websites:events:series', { websiteId, ...query }],
    queryFn: ({ signal }) => get(`/websites/${websiteId}/events/series`, query, undefined, signal),
    enabled: !!websiteId,
    ...options,
  });
}
