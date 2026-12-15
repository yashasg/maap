import { useFilterParameters } from '@/components/hooks/useFilterParameters';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useModified } from '../useModified';

export function useWeeklyTrafficQuery(websiteId: string, params?: Record<string, string | number>) {
  const { get, useQuery } = useApi();
  const { modified } = useModified(`sessions`);
  const { startAt, endAt, timezone } = useDateParameters();
  const filters = useFilterParameters();
  const query = { startAt, endAt, timezone, ...params, ...filters };

  return useQuery({
    queryKey: ['sessions', { websiteId, modified, ...query }],
    queryFn: ({ signal }) =>
      get(`/websites/${websiteId}/sessions/weekly`, query, undefined, signal),
  });
}
