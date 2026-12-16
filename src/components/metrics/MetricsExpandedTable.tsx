import { Button, Input, Stack } from '@grafana/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { Pager } from '@/components/common/Pager';
import { type RecordColumn, RecordsTable } from '@/components/common/RecordsTable';
import { useMessages, useWebsiteExpandedMetricsQuery } from '@/components/hooks';
import { useDebounce } from '@/components/hooks/useDebounce';
import { X } from '@/components/icons';
import { DownloadButton } from '@/components/input/DownloadButton';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { DEFAULT_PAGE_SIZE, SESSION_COLUMNS } from '@/lib/constants';
import { formatShortTime } from '@/lib/format';

export interface MetricsExpandedTableProps {
  websiteId: string;
  type?: string;
  title?: string;
  dataFilter?: (data: any) => any;
  onSearch?: (search: string) => void;
  params?: { [key: string]: any };
  allowSearch?: boolean;
  allowDownload?: boolean;
  renderLabel?: (row: any, index: number) => ReactNode;
  onClose?: () => void;
  children?: ReactNode;
}

export function MetricsExpandedTable({
  websiteId,
  type,
  title,
  params,
  allowSearch = true,
  allowDownload = true,
  onClose,
  children,
}: MetricsExpandedTableProps) {
  const [input, setInput] = useState('');
  const search = useDebounce(input, 300);
  const [page, setPage] = useState(1);
  const { t, labels } = useMessages();
  const isType = ['browser', 'country', 'device', 'os'].includes(type);
  const showBounceDuration = SESSION_COLUMNS.includes(type);

  const { data, isLoading, isFetching, error } = useWebsiteExpandedMetricsQuery(websiteId, {
    type,
    search: isType ? undefined : search,
    ...params,
  });

  useEffect(() => {
    setPage(1);
  }, [type, search]);

  const items = data?.map(({ name, ...props }) => ({ label: name, ...props }));
  const pageItems = items?.slice((page - 1) * DEFAULT_PAGE_SIZE, page * DEFAULT_PAGE_SIZE);
  const columns: RecordColumn<(typeof items)[number]>[] = [
    {
      id: 'label',
      label: title,
      width: 'minmax(200px, 2fr)',
      render: row => <MetricLabel type={type} data={row} />,
    },
    {
      id: 'visitors',
      label: t(labels.visitors),
      width: '120px',
      align: 'end',
      render: row => row.visitors?.toLocaleString(),
    },
    {
      id: 'visits',
      label: t(labels.visits),
      width: '120px',
      align: 'end',
      render: row => row.visits?.toLocaleString(),
    },
    {
      id: 'pageviews',
      label: t(labels.views),
      width: '120px',
      align: 'end',
      render: row => row.pageviews?.toLocaleString(),
    },
  ];
  if (showBounceDuration) {
    columns.push(
      {
        id: 'bounceRate',
        label: t(labels.bounceRate),
        width: '120px',
        align: 'end',
        render: row => `${Math.round((Math.min(row.visits, row.bounces) / row.visits) * 100)}%`,
      },
      {
        id: 'visitDuration',
        label: t(labels.visitDuration),
        width: '120px',
        align: 'end',
        render: row => {
          const n = row.totaltime / row.visits;
          return `${n < 0 ? '-' : ''}${formatShortTime(Math.abs(~~n), ['m', 's'], ' ')}`;
        },
      },
    );
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', paddingBottom: 12 }}>
        {allowSearch && (
          <div style={{ width: '100%', maxWidth: '28rem', minWidth: 0 }}>
            <Input
              type="search"
              aria-label={t(labels.search)}
              placeholder={t(labels.search)}
              value={input}
              onChange={event => setInput(event.currentTarget.value)}
            />
          </div>
        )}
        <Stack justifyContent="flex-end" grow={1} gap={1.5}>
          {children}
          {allowDownload && <DownloadButton filename={type} data={data} />}
          {onClose && (
            <Button onClick={onClose} aria-label={t(labels.close)} variant="secondary" fill="text">
              <X size={16} />
            </Button>
          )}
        </Stack>
      </div>
      <LoadingPanel
        data={data}
        isFetching={isFetching}
        isLoading={isLoading}
        error={error}
        height="100%"
        loadingIcon="spinner"
      >
        <OverlayScrollArea
          orientation="both"
          style={{
            height: '100%',
            minHeight: 0,
            ['--overlay-scrollbar-viewport-padding-right' as string]: '14px',
            ['--overlay-scrollbar-vertical-margin-right' as string]: '6px',
          }}
        >
          {pageItems && <RecordsTable aria-label={title} columns={columns} data={pageItems} />}
        </OverlayScrollArea>
      </LoadingPanel>
      {items && items.length > 0 && (
        <div style={{ display: 'flex', paddingTop: 12 }}>
          <Pager
            page={page}
            pageSize={DEFAULT_PAGE_SIZE}
            count={items.length}
            onPageChange={setPage}
          />
        </div>
      )}
    </>
  );
}
