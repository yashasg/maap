import { PageLoading } from '@/app/PageLoading';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { useEventStatsQuery } from '@/components/hooks/queries/useEventStatsQuery';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { formatLongNumber } from '@/lib/format';

export function EventsMetricsBar({ websiteId }: { websiteId: string }) {
  const { timezone } = useTimezone();
  const { isAllTime, hasComparison } = useDateRange({ timezone });
  const { t, labels, getErrorMessage } = useMessages();
  const { data, isLoading, isFetching, error } = useEventStatsQuery({
    websiteId,
  });

  const { events, visitors, visits, uniqueEvents, comparison } = data || {};
  const showChange = !isAllTime && hasComparison;

  const metrics = data
    ? [
        {
          value: visitors,
          label: t(labels.visitors),
          change: visitors - comparison.visitors,
          formatValue: formatLongNumber,
        },
        {
          value: visits,
          label: t(labels.visits),
          change: visits - comparison.visits,
          formatValue: formatLongNumber,
        },
        {
          value: events,
          label: t(labels.events),
          change: events - comparison.events,
          formatValue: formatLongNumber,
        },
        {
          value: uniqueEvents,
          label: t(labels.uniqueEvents),
          change: uniqueEvents - comparison.uniqueEvents,
          formatValue: formatLongNumber,
        },
      ]
    : null;

  return (
    <LoadingPanel
      role="group"
      aria-label={t(labels.events)}
      data={metrics}
      isLoading={isLoading}
      isFetching={isFetching}
      error={getErrorMessage(error)}
      minHeight="136px"
      loadingContent={
        <>
          {/* Match the four cards' responsive rows, including the joined grid's divider. */}
          <div style={{ visibility: 'hidden' }}>
            <MetricsBar
              style={{ gridAutoRows: showChange ? 'calc(8.5rem + 1px)' : 'calc(6.25rem + 1px)' }}
            >
              <div />
              <div />
              <div />
              <div />
            </MetricsBar>
          </div>
          <PageLoading />
        </>
      }
    >
      <MetricsBar>
        {metrics?.map(({ label, value, change, formatValue }) => {
          return (
            <MetricCard
              key={label}
              value={value}
              label={label}
              change={change}
              formatValue={formatValue}
              showChange={showChange}
            />
          );
        })}
      </MetricsBar>
    </LoadingPanel>
  );
}
