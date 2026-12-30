import { serializePropertyFilters } from '@/lib/params';
import type { EventPropertySeriesPoint, PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertySeriesQuery(
  source: PropertyDataSource,
  websiteId: string,
  propertyName: string,
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  { errorCategories, ...options }: ReactQueryOptions & { errorCategories?: true } = {},
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const params = useFilterParameters({ includePagination: false });

  return useQuery<EventPropertySeriesPoint[]>({
    queryKey: [
      `websites:${source}-data:property-series`,
      {
        websiteId,
        propertyName,
        eventName,
        errorCategories,
        propertyFilters,
        startAt,
        endAt,
        unit,
        timezone,
        ...params,
      },
    ],
    queryFn: () =>
      get(
        source === 'event'
          ? `/websites/${websiteId}/event-data-pivot/property-series`
          : `/websites/${websiteId}/session-data/property-series`,
        {
          ...(source === 'event' ? { eventName, errorCategories } : {}),
          propertyName,
          startAt,
          endAt,
          unit,
          timezone,
          ...serializePropertyFilters(propertyFilters),
          ...params,
        },
      ),
    enabled: !!(websiteId && propertyName && (source === 'session' || eventName)),
    ...options,
  });
}
