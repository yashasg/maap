import { keepPreviousData, type QueryClient, useQueryClient } from '@tanstack/react-query';
import type { Website } from '@/generated/prisma/client';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useModified } from '../useModified';

function findCachedWebsite(
  queryClient: QueryClient,
  websiteId?: string,
  modified?: number,
): { website: Website; dataUpdatedAt: number } | undefined {
  if (!websiteId) return undefined;

  let best: { website: Website; dataUpdatedAt: number } | undefined;

  for (const query of queryClient.getQueryCache().findAll({ queryKey: ['websites'] })) {
    const updatedAt = query.state.dataUpdatedAt;
    if (query.state.data === undefined || (modified && updatedAt < modified)) continue;
    if (best && updatedAt <= best.dataUpdatedAt) continue;

    const items = (query.state.data as { data?: Website[] } | undefined)?.data;
    const website = Array.isArray(items) ? items.find(item => item?.id === websiteId) : undefined;
    if (website) {
      best = { website, dataUpdatedAt: updatedAt };
    }
  }

  return best;
}

export function useWebsiteQuery(websiteId?: string, options?: ReactQueryOptions) {
  const queryClient = useQueryClient();
  const { get, useQuery } = useApi();
  const { modified } = useModified(`website:${websiteId}`);

  return useQuery({
    queryKey: ['website', { websiteId, modified }],
    queryFn: () => get(`/websites/${websiteId}`),
    enabled: !!websiteId,
    placeholderData: keepPreviousData,
    initialData: () => findCachedWebsite(queryClient, websiteId, modified)?.website,
    initialDataUpdatedAt: () => findCachedWebsite(queryClient, websiteId, modified)?.dataUpdatedAt,
    ...options,
  });
}
