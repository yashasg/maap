'use client';

import { Button, Loading } from '@umami/react-zen';
import { useMemo } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { usePropertyNumericStatsQuery } from '@/components/hooks/queries/usePropertyNumericStatsQuery';
import { formatLongNumber } from '@/lib/format';
import type { EventFilterSpec } from '@/lib/types';
import styles from './BoardTelemetryWidgets.module.css';
import {
  describeQueryError,
  formatFilterSummary,
  toFiniteCount,
  toPivotPropertyFilters,
} from './eventFilters';

const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export interface NumericPropertyStatsProps {
  websiteId: string;
  eventName?: string;
  propertyName?: string;
  filters?: EventFilterSpec[];
  unit?: string;
  isPreview?: boolean;
}

export function NumericPropertyStats({
  websiteId,
  eventName,
  propertyName,
  filters,
  unit,
}: NumericPropertyStatsProps) {
  const pivotFilters = useMemo(() => toPivotPropertyFilters(filters), [filters]);
  const filterSummary = useMemo(() => formatFilterSummary(filters), [filters]);
  const query = usePropertyNumericStatsQuery(
    'event',
    websiteId,
    propertyName ?? '',
    pivotFilters,
    eventName,
    { staleTime: 30_000 },
  );

  if (!eventName || !propertyName) {
    return (
      <EmptyPlaceholder
        minHeight="220px"
        title="Configure numeric stats"
        description="Choose an event name and numeric property."
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className={styles.state} role="status" aria-label="Loading numeric property statistics">
        <Loading icon="dots" placement="center" />
      </div>
    );
  }

  if (query.error) {
    const errorInfo = describeQueryError(query.error, 'Numeric stats');
    return (
      <EmptyPlaceholder
        minHeight="220px"
        title={errorInfo.title}
        description={errorInfo.description}
      >
        {errorInfo.retryable && query.refetch && (
          <Button size="sm" variant="quiet" onPress={() => query.refetch()}>
            Try again
          </Button>
        )}
      </EmptyPlaceholder>
    );
  }

  if (query.data && toFiniteCount(query.data.count) === 0) {
    return (
      <EmptyPlaceholder
        minHeight="220px"
        title={`No numeric samples recorded for ${propertyName}`}
        description={`No ${eventName} events with a numeric value for this property matched the selected scope.`}
      />
    );
  }

  if (!query.data) {
    return (
      <EmptyPlaceholder
        minHeight="220px"
        title="Numeric stats unavailable"
        description={`No numeric summary was returned for ${propertyName}.`}
      />
    );
  }

  const suffix = unit?.trim() ? ` ${unit.trim()}` : '';
  const formatValue = (value: unknown) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? `${numberFormatter.format(parsed)}${suffix}` : '—';
  };
  const sampleCount = toFiniteCount(query.data.count);

  return (
    <div className={styles.widget}>
      <div className={styles.metricGrid}>
        <Metric label="Average" value={formatValue(query.data.average)} />
        <Metric label="p50 (Median)" value={formatValue(query.data.median)} />
        <Metric label="p95" value={formatValue(query.data.p95)} />
        <Metric
          label="Min – Max"
          value={`${formatValue(query.data.min)} – ${formatValue(query.data.max)}`}
        />
      </div>
      <div className={styles.scope}>
        <span>
          {eventName} · {propertyName}
          {filterSummary ? ` · ${filterSummary}` : ''}
        </span>
        <strong>
          {formatLongNumber(sampleCount)} {sampleCount === 1 ? 'numeric sample' : 'numeric samples'}
        </strong>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.metricCell}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
