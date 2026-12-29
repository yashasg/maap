'use client';

import { Button, useTheme2 } from '@grafana/ui';
import { useCallback, useMemo } from 'react';
import { clientComponent } from '@/app/clientComponent';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { propertyValues } from '@/components/hooks/queries/propertyValues';
import { useApi } from '@/components/hooks/useApi';
import { useDateParameters } from '@/components/hooks/useDateParameters';
import { useFilterParameters } from '@/components/hooks/useFilterParameters';
import { ListTable } from '@/components/metrics/ListTable';
import { getSeriesColors } from '@/lib/colors';
import { formatLongNumber } from '@/lib/format';
import type { EventFilterSpec } from '@/lib/types';
import { useApp } from '@/store/app';
import styles from './BoardTelemetryWidgets.module.css';
import {
  bucketBreakdownRows,
  clampWidgetLimit,
  describeQueryError,
  formatFilterSummary,
  toUniversalEventPropertyParams,
} from './eventFilters';

const DistributionBarChart = clientComponent(
  async () => (await import('@/components/charts/DistributionBarChart')).DistributionBarChart,
  <div style={{ height: 280, display: 'grid', placeItems: 'center' }}>
    <progress aria-label="Loading bar chart" />
  </div>,
);
const PieChart = clientComponent(
  async () => (await import('@/components/charts/PieChart')).PieChart,
  <div style={{ height: 260, display: 'grid', placeItems: 'center' }}>
    <progress aria-label="Loading donut chart" />
  </div>,
);

export interface EventPropertyBreakdownProps {
  websiteId: string;
  eventName?: string;
  propertyName?: string;
  filters?: EventFilterSpec[];
  display?: 'table' | 'bar' | 'donut';
  limit?: number;
  isPreview?: boolean;
}

export function EventPropertyBreakdown({
  websiteId,
  eventName,
  propertyName,
  filters,
  display = 'table',
  limit = 10,
}: EventPropertyBreakdownProps) {
  const { get, useQuery } = useApi();
  const userId = useApp(state => state.user?.id);
  const shareId = useApp(state => state.share?.shareId);
  const { startAt, endAt, timezone } = useDateParameters();
  const boardFilters = useFilterParameters({ includePagination: false });
  const params = {
    startAt,
    endAt,
    timezone,
    eventName,
    ...toUniversalEventPropertyParams(filters, boardFilters),
  };
  const query = useQuery<Array<{ value: string | null; total: number }>>({
    queryKey: [
      'board:event-property-breakdown',
      { userId, shareId, websiteId, propertyName, ...params },
    ],
    queryFn: ({ client, signal }) =>
      propertyValues(
        client,
        get,
        `/websites/${websiteId}/event-data/values`,
        params,
        propertyName,
        signal,
      ),
    enabled: !!(websiteId && eventName && propertyName),
    staleTime: 30_000,
  });
  const rows = useMemo(
    () =>
      bucketBreakdownRows(
        Array.isArray(query.data) ? query.data : [],
        clampWidgetLimit(limit, 10, 100),
      ),
    [query.data, limit],
  );
  const total = useMemo(() => rows.reduce((sum, row) => sum + row.count, 0), [rows]);
  const filterSummary = useMemo(() => formatFilterSummary(filters), [filters]);
  const renderLabel = useCallback(
    (row: { label: string }) => (
      <span className={styles.truncate} title={row.label}>
        {row.label}
      </span>
    ),
    [],
  );
  const displayedRows = useMemo(
    () =>
      rows.map(row => ({
        ...row,
        label: row.isOther ? `Other (${row.hiddenCount} more)` : row.label,
      })),
    [rows],
  );

  const theme = useTheme2();
  const chartData = useMemo(() => {
    if (display !== 'donut') return;
    const palette = getSeriesColors(theme);
    return {
      labels: displayedRows.map(row => row.label),
      datasets: [
        {
          data: displayedRows.map(row => row.count),
          backgroundColor: displayedRows.map((_, index) => palette[index % palette.length]),
          borderWidth: 0,
        },
      ],
    };
  }, [display, displayedRows, theme]);

  if (!eventName || !propertyName) {
    return (
      <EmptyPlaceholder
        minHeight="220px"
        title="Configure breakdown"
        description="Choose an event name and property to break down."
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className={styles.state} role="status" aria-label="Loading event property breakdown">
        <progress aria-hidden="true" />
      </div>
    );
  }

  if (query.error) {
    const errorInfo = describeQueryError(query.error, 'Event breakdown');
    return (
      <EmptyPlaceholder
        minHeight="220px"
        title={errorInfo.title}
        description={errorInfo.description}
      >
        {errorInfo.retryable && query.refetch && (
          <Button size="sm" fill="text" onClick={() => query.refetch()}>
            Try again
          </Button>
        )}
      </EmptyPlaceholder>
    );
  }

  if (!Array.isArray(query.data) || !query.data.length) {
    return (
      <EmptyPlaceholder
        minHeight="220px"
        title={`No matching events for ${eventName}`}
        description={`No values recorded for ${propertyName} in the selected scope.`}
      />
    );
  }

  return (
    <div className={styles.widget}>
      <div className={styles.scope}>
        <span>
          {eventName} · {propertyName}
          {filterSummary ? ` · ${filterSummary}` : ''}
        </span>
        <strong>
          {formatLongNumber(total)} {total === 1 ? 'event' : 'events'}
        </strong>
      </div>

      {display === 'bar' ? (
        <div className={styles.chartStack}>
          <DistributionBarChart data={displayedRows} horizontal height="280px" />
          <ListTable
            data={displayedRows}
            title="Value"
            metric="Events"
            itemCount={displayedRows.length}
            animate={false}
            renderLabel={renderLabel}
          />
        </div>
      ) : chartData ? (
        <div className={styles.donutLayout}>
          <PieChart type="doughnut" chartData={chartData} height="260px" />
          <ul className={styles.legend} aria-label={`${propertyName} breakdown`}>
            {displayedRows.map((row, index) => (
              <li className={styles.legendRow} key={row.label}>
                <span
                  className={styles.swatch}
                  style={{ backgroundColor: chartData.datasets[0].backgroundColor[index] }}
                  aria-hidden="true"
                />
                <span className={styles.truncate} title={row.label}>
                  {row.label}
                </span>
                <span className={styles.numeric}>
                  {formatLongNumber(row.count)} · {row.percent.toFixed(1)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ListTable
          data={displayedRows}
          title="Value"
          metric="Events"
          itemCount={displayedRows.length}
          animate={false}
          renderLabel={renderLabel}
        />
      )}
    </div>
  );
}
