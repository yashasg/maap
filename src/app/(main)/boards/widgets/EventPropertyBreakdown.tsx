'use client';

import { Button } from '@grafana/ui';
import { useCallback, useMemo } from 'react';
import { clientComponent } from '@/app/clientComponent';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { useApi } from '@/components/hooks/useApi';
import { useDateParameters } from '@/components/hooks/useDateParameters';
import { useFilterParameters } from '@/components/hooks/useFilterParameters';
import { ListTable } from '@/components/metrics/ListTable';
import { CHART_COLORS } from '@/lib/constants';
import { formatLongNumber } from '@/lib/format';
import type { EventFilterSpec } from '@/lib/types';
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
  const { startAt, endAt, timezone } = useDateParameters();
  const boardFilters = useFilterParameters({ includePagination: false });
  const params = {
    startAt,
    endAt,
    timezone,
    eventName,
    propertyName,
    ...toUniversalEventPropertyParams(filters, boardFilters),
  };
  const query = useQuery<Array<{ value: string | null; total: number }>>({
    queryKey: ['board:event-property-breakdown', { websiteId, ...params }],
    queryFn: ({ signal }) =>
      get(`/websites/${websiteId}/event-data/values`, params, undefined, signal),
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

  const chartData = useMemo(
    () =>
      display === 'donut'
        ? {
            labels: displayedRows.map(row => row.label),
            datasets: [
              {
                data: displayedRows.map(row => row.count),
                backgroundColor: displayedRows.map(
                  (_, index) => CHART_COLORS[index % CHART_COLORS.length],
                ),
                borderWidth: 0,
              },
            ],
          }
        : undefined,
    [display, displayedRows],
  );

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
      ) : display === 'donut' ? (
        <div className={styles.donutLayout}>
          <PieChart type="doughnut" chartData={chartData} height="260px" />
          <ul className={styles.legend} aria-label={`${propertyName} breakdown`}>
            {displayedRows.map((row, index) => (
              <li className={styles.legendRow} key={row.label}>
                <span
                  className={styles.swatch}
                  style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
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
