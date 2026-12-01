'use client';

import { Button, Loading } from '@umami/react-zen';
import { useMemo } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { useApi } from '@/components/hooks/useApi';
import { useDateParameters } from '@/components/hooks/useDateParameters';
import { useFilterParameters } from '@/components/hooks/useFilterParameters';
import { formatLongNumber } from '@/lib/format';
import type { EventFilterSpec } from '@/lib/types';
import styles from './BoardTelemetryWidgets.module.css';
import {
  describeQueryError,
  formatFilterSummary,
  toFiniteCount,
  toUniversalEventPropertyParams,
} from './eventFilters';

const ratioFormatter = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

interface EventStatsResponse {
  data: {
    events: number;
    comparison?: { events: number };
  };
}

export interface EventStatCardProps {
  websiteId: string;
  mode?: 'count' | 'ratio';
  eventName?: string;
  filters?: EventFilterSpec[];
  numeratorLabel?: string;
  denominatorEventName?: string;
  denominatorFilters?: EventFilterSpec[];
  denominatorLabel?: string;
  isPreview?: boolean;
}

export function EventStatCard({
  websiteId,
  mode = 'count',
  eventName,
  filters,
  numeratorLabel,
  denominatorEventName,
  denominatorFilters,
  denominatorLabel,
}: EventStatCardProps) {
  const numerator = useEventCount(websiteId, 'numerator', eventName, filters, true);
  const denominator = useEventCount(
    websiteId,
    'denominator',
    denominatorEventName,
    denominatorFilters,
    mode === 'ratio' && !!denominatorEventName,
  );

  if (mode === 'ratio' && !denominatorEventName) {
    return (
      <EmptyPlaceholder
        minHeight="180px"
        title="Configure ratio"
        description="Choose a denominator event to calculate this ratio."
      />
    );
  }

  if (numerator.isLoading || (mode === 'ratio' && denominator.isLoading)) {
    return (
      <div className={styles.state} role="status" aria-label="Loading event statistic">
        <Loading icon="dots" placement="center" />
      </div>
    );
  }

  const queryError = numerator.error || (mode === 'ratio' ? denominator.error : null);
  if (queryError) {
    const errorInfo = describeQueryError(queryError, 'Event statistic');
    const retry = () => {
      if (numerator.error) numerator.refetch?.();
      if (mode === 'ratio' && denominator.error) denominator.refetch?.();
    };
    return (
      <EmptyPlaceholder
        minHeight="180px"
        title={errorInfo.title}
        description={errorInfo.description}
      >
        {errorInfo.retryable && (numerator.refetch || denominator.refetch) && (
          <Button size="sm" variant="quiet" onPress={retry}>
            Try again
          </Button>
        )}
      </EmptyPlaceholder>
    );
  }

  const numeratorCount = toFiniteCount(numerator.data?.events);
  const numeratorScope = formatScope(eventName, filters);

  if (mode === 'count') {
    const rawComparison = numerator.data?.comparison?.events;
    const comparison =
      rawComparison != null && Number.isFinite(Number(rawComparison))
        ? Number(rawComparison)
        : null;
    const delta = comparison == null ? null : numeratorCount - comparison;

    return (
      <div className={styles.statWidget}>
        <div className={styles.statValueRow}>
          <strong className={styles.statValue}>{formatLongNumber(numeratorCount)}</strong>
          {delta != null && (
            <span className={styles.delta} data-positive={delta >= 0}>
              {delta >= 0 ? '+' : ''}
              {formatLongNumber(delta)}
            </span>
          )}
        </div>
        <span className={styles.statUnit}>
          {numeratorCount === 1 ? 'event occurrence' : 'event occurrences'}
        </span>
        <div className={styles.scope}>
          <span>{numeratorScope || 'All custom events'}</span>
        </div>
      </div>
    );
  }

  const denominatorCount = toFiniteCount(denominator.data?.events);
  const denominatorScope = formatScope(denominatorEventName, denominatorFilters);
  const numeratorName = numeratorLabel?.trim() || eventName?.trim() || 'Numerator';
  const denominatorName = denominatorLabel?.trim() || denominatorEventName?.trim() || 'Denominator';

  return (
    <div className={styles.statWidget}>
      <strong className={styles.statValue}>
        {denominatorCount === 0
          ? 'Not available'
          : `${ratioFormatter.format((numeratorCount / denominatorCount) * 100)}%`}
      </strong>
      {denominatorCount === 0 && <span className={styles.statUnit}>Denominator has 0 events</span>}
      <div className={styles.ratioRows}>
        <div>
          <span title={numeratorName}>{numeratorName}</span>
          <strong>{formatLongNumber(numeratorCount)}</strong>
        </div>
        <div>
          <span title={denominatorName}>{denominatorName}</span>
          <strong>{formatLongNumber(denominatorCount)}</strong>
        </div>
      </div>
      <div className={styles.rawCounts}>
        {formatLongNumber(numeratorCount)} / {formatLongNumber(denominatorCount)} events
      </div>
      {(numeratorScope || denominatorScope) && (
        <div className={styles.scope}>
          <span>
            {numeratorScope || 'All events'} / {denominatorScope}
          </span>
        </div>
      )}
    </div>
  );
}

function useEventCount(
  websiteId: string,
  role: 'numerator' | 'denominator',
  eventName?: string,
  filters?: EventFilterSpec[],
  enabled = true,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, timezone } = useDateParameters();
  const boardFilters = useFilterParameters({ includePagination: false });
  const eventPropertyFilters = useMemo(() => toUniversalEventPropertyParams(filters), [filters]);
  const event = eventName?.trim() ? `eq.${eventName.trim()}` : undefined;

  return useQuery<EventStatsResponse, Error, EventStatsResponse['data']>({
    queryKey: [
      'board:event-stat',
      role,
      { websiteId, event, startAt, endAt, timezone, ...boardFilters, ...eventPropertyFilters },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/events/stats`, {
        startAt,
        endAt,
        timezone,
        event,
        ...boardFilters,
        ...eventPropertyFilters,
      }),
    select: response => response.data,
    enabled: enabled && !!websiteId,
    staleTime: 30_000,
  });
}

function formatScope(eventName?: string, filters?: EventFilterSpec[]) {
  return [eventName?.trim(), formatFilterSummary(filters)].filter(Boolean).join(' · ');
}
