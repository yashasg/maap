'use client';

import { Stack, Text } from '@grafana/ui';
import { useMemo } from 'react';
import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import { Empty } from '@/components/common/Empty';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Pager } from '@/components/common/Pager';
import { RecordsTable } from '@/components/common/RecordsTable';
import {
  useMessages,
  useMobile,
  useNavigation,
  useSessionDataPivotQuery,
} from '@/components/hooks';
import type { PropertyFilter, SessionDataPivotRow } from '@/lib/types';

export function SessionDataPivotTable({
  websiteId,
  propertyName,
  propertyKeys: providedPropertyKeys,
  propertyFilters = [],
}: {
  websiteId: string;
  propertyName: string;
  propertyKeys?: string[];
  propertyFilters?: PropertyFilter[];
}) {
  const { t, labels } = useMessages();
  const { router, updateParams } = useNavigation();
  const { isMobile } = useMobile();

  const pivotQuery = useSessionDataPivotQuery(websiteId, propertyName, propertyFilters);

  const propertyKeys = useMemo(() => {
    if (providedPropertyKeys) return providedPropertyKeys;
    return [];
  }, [providedPropertyKeys]);

  const tableMinWidth = useMemo(
    () => `${72 + 220 + 180 + propertyKeys.length * 160}px`,
    [propertyKeys.length],
  );

  const tableData = useMemo(() => {
    if (!pivotQuery.data?.data) return [];

    const rows: SessionDataPivotRow[] = pivotQuery.data.data;
    return rows.map(({ propertyKeys, propertyValues, ...row }) => ({
      ...row,
      properties: new Map(propertyKeys.map((key, i) => [key, propertyValues[i]])),
    }));
  }, [pivotQuery.data]);

  const tableQuery = useMemo(
    () => (pivotQuery.data ? { ...pivotQuery.data, data: tableData } : undefined),
    [pivotQuery.data, tableData],
  );

  const showPager = tableQuery && tableQuery.count > tableQuery.pageSize;

  const handlePageChange = (page: number) => {
    router.push(updateParams({ page }));
  };

  const renderTruncatedText = (value: string) => (
    <div style={{ display: 'flex', minWidth: '0', width: '100%', overflow: 'hidden' }}>
      <span style={{ display: 'flex', minWidth: 0, maxWidth: '100%' }}>
        <Text truncate title={value}>
          {value}
        </Text>
      </span>
    </div>
  );

  const renderTable = (displayMode: 'cards' | 'table') => (
    <RecordsTable
      data={tableData}
      getRowId={row => row.sessionId}
      style={{ width: '100%' }}
      displayMode={displayMode}
      columns={[
        {
          id: 'session',
          label: t(labels.session),
          width: '72px',
          render: row => (
            <Link href={updateParams({ session: row.sessionId })}>
              <Avatar seed={row.sessionId} size={32} />
            </Link>
          ),
        },
        ...propertyKeys.map(key => ({
          id: `property:${key}`,
          label: key,
          width: '160px',
          render: (row: (typeof tableData)[number]) =>
            renderTruncatedText(row.properties.get(key) ?? ''),
        })),
        {
          id: 'distinctId',
          label: 'Distinct ID',
          width: '220px',
          render: row => renderTruncatedText(row.distinctId || ''),
        },
        {
          id: 'createdAt',
          label: t(labels.created),
          width: '180px',
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
      ]}
    />
  );

  return (
    <Stack direction="column" gap={2} minWidth="0" width="100%" maxWidth="100%">
      <LoadingPanel
        data={tableQuery?.data}
        isLoading={pivotQuery.isLoading}
        isFetching={pivotQuery.isFetching}
        error={pivotQuery.error}
        renderEmpty={() => <Empty />}
      >
        <Stack direction="column" gap={2} minWidth="0" width="100%" maxWidth="100%">
          {isMobile ? (
            renderTable('cards')
          ) : (
            <div
              style={{ width: '100%', maxWidth: '100%', overflowX: 'auto', overflowY: 'hidden' }}
            >
              <div style={{ width: tableMinWidth, minWidth: tableMinWidth }}>
                {renderTable('table')}
              </div>
            </div>
          )}
          {showPager && tableQuery && (
            <div style={{ display: 'flex', marginTop: 24 }}>
              <Pager
                page={tableQuery.page}
                pageSize={tableQuery.pageSize}
                count={tableQuery.count}
                onPageChange={handlePageChange}
              />
            </div>
          )}
        </Stack>
      </LoadingPanel>
    </Stack>
  );
}
