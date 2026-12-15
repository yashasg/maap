import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export type WebsiteMetricsData = {
  x: string;
  y: number;
}[];

export function useWebsiteMetricsQuery(
  websiteId: string,
  params: { type: string; limit?: number; search?: string },
  options?: ReactQueryOptions<WebsiteMetricsData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt } = useDateParameters();
  const filters = useFilterParameters();

  const query = { startAt, endAt, ...filters, ...params };
  return useQuery<WebsiteMetricsData>({
    queryKey: ['websites:metrics', { websiteId, ...query }],
    queryFn: ({ signal }) => get(`/websites/${websiteId}/metrics`, query, undefined, signal),
    enabled: !!websiteId,
    placeholderData: keepPreviousData,
    ...options,
  });
}
