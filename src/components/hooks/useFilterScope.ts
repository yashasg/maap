import { BOARD_TYPES } from '@/lib/boards';
import { allowShareFilter, excludeShareFilterParam } from '@/lib/share';
import { useBoard } from './context/useBoard';
import { useShare } from './context/useShare';
import { useNavigation } from './useNavigation';

export function useFilterScope() {
  const { pathname, query, websiteId } = useNavigation();
  const board = useBoard();
  const allowFilter = allowShareFilter(useShare()?.parameters);
  const isDashboard =
    /^\/(?:teams\/[^/]+\/)?websites\/[^/]+\/app-reports\/dashboards\/?$/.test(pathname) ||
    (board?.board.type === BOARD_TYPES.website && !board.editing);
  const allowEventProperties = allowFilter && (isDashboard || pathname.endsWith('/events'));

  return { pathname, query, websiteId, isDashboard, allowFilter, allowEventProperties };
}

export function clearDashboardFilters(query: Record<string, string>) {
  return {
    ...Object.fromEntries(
      Object.keys(query)
        .filter(excludeShareFilterParam)
        .map(key => [key, undefined]),
    ),
    search: undefined,
    testMode: query.tag === 'test' || query.tag === 'eq.test' ? 'true' : query.testMode,
  };
}
