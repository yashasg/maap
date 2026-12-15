import { keepPreviousData, type UseQueryOptions } from '@tanstack/react-query';
import { useDateParameters } from '@/components/hooks/useDateParameters';
import { useApi } from '../useApi';
import { useFilterParameters } from '../useFilterParameters';

export interface RevenueStatsData {
  sum: number;
  count: number;
  average: number;
  unique_count: number;
  arpu: number;
  comparison: {
    sum: number;
    count: number;
    average: number;
    unique_count: number;
    arpu: number;
  };
}

export function useRevenueStatsQuery(
  {
    websiteId,
    currency,
    compare,
  }: {
    websiteId: string;
    currency: string;
    compare?: string;
  },
  options?: UseQueryOptions<RevenueStatsData, Error, RevenueStatsData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const params = { currency, compare, startAt, endAt, ...filters };

  return useQuery<RevenueStatsData>({
    queryKey: ['websites:revenue:stats', { websiteId, ...params }],
    queryFn: ({ signal }) => get(`/websites/${websiteId}/revenue/stats`, params, undefined, signal),
    enabled: !!(websiteId && currency),
    placeholderData: keepPreviousData,
    ...options,
  });
}
