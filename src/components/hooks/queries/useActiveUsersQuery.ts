import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useFilterParameters } from '../useFilterParameters';

export function useActiveUsersQuery(websiteId: string, options?: ReactQueryOptions) {
  const { get, useQuery } = useApi();
  const filters = useFilterParameters({ includePagination: false });
  const params = Object.fromEntries(
    Object.entries(filters).filter(
      ([key]) => key === 'tag' || key === 'timezone' || /^epf\d+$/.test(key),
    ),
  );
  return useQuery<any>({
    queryKey: ['websites:active', websiteId, params],
    queryFn: ({ signal }) => get(`/websites/${websiteId}/active`, params, undefined, signal),
    enabled: !!websiteId,
    ...options,
  });
}
