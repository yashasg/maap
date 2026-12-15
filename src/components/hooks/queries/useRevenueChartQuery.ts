import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export interface RevenueChartData {
  chart: { x: string; t: string; y: number; count: number }[];
}

export function useRevenueChartQuery(
  websiteId: string,
  currency: string,
  options?: ReactQueryOptions<RevenueChartData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, timezone, unit } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const params = { currency, startAt, endAt, timezone, unit, ...filters };

  return useQuery<RevenueChartData>({
    queryKey: ['websites:revenue:chart', { websiteId, ...params }],
    queryFn: ({ signal }) => get(`/websites/${websiteId}/revenue/chart`, params, undefined, signal),
    enabled: !!(websiteId && currency),
    placeholderData: keepPreviousData,
    ...options,
  });
}
