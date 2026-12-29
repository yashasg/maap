import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useApp } from '@/store/app';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';
import { propertyValues } from './propertyValues';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertyValuesQuery(
  source: PropertyDataSource,
  websiteId: string,
  propertyName: string,
  dataType?: number,
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  options?: ReactQueryOptions,
) {
  const { get, useQuery } = useApi();
  const userId = useApp(state => state.user?.id);
  const shareId = useApp(state => state.share?.shareId);
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const params = useFilterParameters({
    includePagination: false,
    excludeEventProperty: source === 'event' ? propertyName : undefined,
  });

  return useQuery<any>({
    queryKey: [
      `websites:${source}-data:values`,
      {
        userId,
        shareId,
        websiteId,
        propertyName,
        dataType,
        eventName,
        propertyFilters,
        startAt,
        endAt,
        unit,
        timezone,
        ...params,
      },
    ],
    queryFn: ({ client, signal }) => {
      const path =
        source === 'event'
          ? `/websites/${websiteId}/event-data/values`
          : `/websites/${websiteId}/session-data/values`;
      const scope = {
        ...params,
        ...(source === 'event' && eventName ? { eventName } : {}),
        startAt,
        endAt,
        unit,
        timezone,
        dataType,
        ...serializePropertyFilters(propertyFilters),
      };
      // Batch event breakdowns, not typed filter pickers or session lookups.
      return source === 'event' && dataType === undefined
        ? propertyValues(client, get, path, scope, propertyName, signal)
        : get(path, { ...scope, propertyName }, undefined, signal);
    },
    enabled: !!(websiteId && propertyName),
    ...options,
  });
}
