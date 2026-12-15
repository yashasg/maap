import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export type RevenueMetricType = 'country' | 'region' | 'referrer' | 'channel';

export type RevenueMetricsData = {
  name: string;
  value: number;
  country?: string;
}[];

export function useRevenueMetricsQuery(
  websiteId: string,
  params: { type: RevenueMetricType; currency: string },
  options?: ReactQueryOptions<RevenueMetricsData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const query = { startAt, endAt, ...filters, ...params };

  return useQuery<RevenueMetricsData>({
    queryKey: ['websites:revenue:metrics', { websiteId, ...query }],
    queryFn: ({ signal }) =>
      get(`/websites/${websiteId}/revenue/metrics`, query, undefined, signal),
    enabled: !!(websiteId && params.currency && params.type),
    placeholderData: keepPreviousData,
    ...options,
  });
}
