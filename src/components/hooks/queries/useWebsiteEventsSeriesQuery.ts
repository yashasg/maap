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
    ...(limit ? { limit } : {}),
    ...(eventNames?.length ? { event: `eq.${eventNames.join(',')}` } : {}),
    ...(groupByProperty ? { groupByProperty } : {}),
    ...toUniversalEventPropertyParams(eventFilters),
  };

  return useQuery({
    queryKey: [
      'websites:events:series',
      { websiteId, startAt, endAt, unit, timezone, ...filters, ...query },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/events/series`, {
        startAt,
        endAt,
        unit,
        timezone,
        ...filters,
        ...query,
      }),
    enabled: !!websiteId,
    ...options,
  });
}
