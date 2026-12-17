import { Button, Input, Stack } from '@grafana/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { LayoutGrid, Table2 } from 'lucide-react';
import {
  cloneElement,
  isValidElement,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Pager } from '@/components/common/Pager';
import { useMessages, useMobile, useNavigation } from '@/components/hooks';
import { getItem, setItem } from '@/lib/storage';
import type { PageResult } from '@/lib/types';

const DEFAULT_SEARCH_DELAY = 600;
const DISPLAY_MODE_STORAGE_KEY = 'umami.datagrid.displayMode';

type DisplayMode = 'table' | 'cards';

export interface DataGridProps {
  query: UseQueryResult<PageResult<any>, any>;
  searchDelay?: number;
  searchWidth?: number;
  allowSearch?: boolean;
  allowPaging?: boolean;
  autoFocus?: boolean;
  renderActions?: () => ReactNode;
  renderEmpty?: () => ReactNode;
  staleMessage?: string;
  children: ReactNode | ((data: any) => ReactNode);
}

export function DataGrid({
  query,
  searchDelay = 600,
  searchWidth,
  allowSearch,
  allowPaging = true,
  autoFocus,
  renderActions,
  renderEmpty = () => <Empty />,
  staleMessage,
  children,
}: DataGridProps) {
  const { t, labels } = useMessages();
  const { data, error, isLoading, isFetching } = query;
  const showStale = !!(error && data && staleMessage);
  const { router, updateParams, query: queryParams } = useNavigation();
  const [search, setSearch] = useState(queryParams?.search || data?.search || '');
  const pushedSearch = useRef<string | null>(null);
  const showPager = allowPaging && data && data.count > 0;
  const { isMobile } = useMobile();
  const [userDisplayMode, setUserDisplayMode] = useState<DisplayMode | null>(() => {
    const stored = getItem(DISPLAY_MODE_STORAGE_KEY);
    return stored === 'table' || stored === 'cards' ? stored : null;
  });

  const displayMode: DisplayMode | undefined = isMobile ? 'cards' : (userDisplayMode ?? undefined);

  const handleToggleDisplayMode = () => {
    const next: DisplayMode = displayMode === 'cards' ? 'table' : 'cards';
    setItem(DISPLAY_MODE_STORAGE_KEY, next);
    setUserDisplayMode(next);
  };

  const handlePageChange = useCallback(
    (page: number) => {
      router.push(updateParams({ search, page }));
    },
    [router, updateParams, search],
  );

  useEffect(() => {
    const currentSearch = queryParams?.search || '';
    const isOwnPush = currentSearch === pushedSearch.current;

    // Clear on every URL change so a push that never landed can't hide a later one.
    pushedSearch.current = null;

    // The URL is catching up with our own debounced push: keep anything typed since then.
    if (isOwnPush) {
      return;
    }

    setSearch(currentSearch);
  }, [queryParams?.search]);

  useEffect(() => {
    const currentSearch = queryParams?.search || '';

    if (search === currentSearch) {
      return;
    }

    const timer = window.setTimeout(() => {
      pushedSearch.current = search;
      router.push(updateParams({ search: search || undefined, page: 1 }));
    }, searchDelay || DEFAULT_SEARCH_DELAY);

    return () => window.clearTimeout(timer);
  }, [queryParams?.search, router, search, searchDelay, updateParams]);

  const child = data ? (typeof children === 'function' ? children(data) : children) : null;

  const toggleLabel =
    displayMode === 'cards' ? t(labels.switchToTableView) : t(labels.switchToCardView);

  return (
    <Stack direction="column" gap={2} minHeight="300px">
      <Stack alignItems="center" wrap gap={1.5}>
        {allowSearch && (
          <div style={{ width: '100%', maxWidth: searchWidth ?? '28rem' }}>
            <Input
              type="search"
              aria-label={t(labels.search)}
              value={search}
              onChange={event => setSearch(event.currentTarget.value)}
              autoFocus={autoFocus}
              placeholder={t(labels.search)}
            />
          </div>
        )}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            width: isMobile ? '100%' : undefined,
            marginInlineStart: isMobile ? undefined : 'auto',
          }}
        >
          {renderActions?.()}
          {!isMobile && (
            <Button
              variant="secondary"
              fill="text"
              aria-label={toggleLabel}
              tooltip={toggleLabel}
              onClick={handleToggleDisplayMode}
            >
              {displayMode === 'cards' ? <Table2 size={16} /> : <LayoutGrid size={16} />}
            </Button>
          )}
        </div>
      </Stack>
      {showStale && <div role="alert">{staleMessage}</div>}
      <LoadingPanel
        data={data?.data}
        isLoading={isLoading}
        isFetching={isFetching}
        error={showStale ? undefined : error}
        renderEmpty={renderEmpty}
      >
        {data && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr)',
              overflowX: 'auto',
            }}
          >
            <Stack direction="column" gap={0}>
              {isValidElement<{ displayMode?: DisplayMode }>(child)
                ? cloneElement(child, { displayMode })
                : child}
            </Stack>
          </div>
        )}
      </LoadingPanel>
      {showPager && (
        <div style={{ display: 'flex', marginTop: 16 }}>
          <Pager
            page={data.page}
            pageSize={data.pageSize}
            count={data.count}
            isCapped={data.isCapped}
            onPageChange={handlePageChange}
          />
        </div>
      )}
    </Stack>
  );
}
