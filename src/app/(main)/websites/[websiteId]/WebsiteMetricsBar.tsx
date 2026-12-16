import { Text } from '@grafana/ui';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { useWebsiteStatsQuery } from '@/components/hooks/queries/useWebsiteStatsQuery';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { formatLongNumber, formatShortTime } from '@/lib/format';

interface WebsiteMetric {
  label: string;
  unitHint: string;
  value: number;
  prev?: number;
  change: number;
  formatValue: (n: number) => string;
  reverseColors?: boolean;
}

export function WebsiteMetricsBar({
  websiteId,
  compareMode,
}: {
  websiteId: string;
  showChange?: boolean;
  compareMode?: boolean;
}) {
  const { timezone } = useTimezone();
  const { isAllTime, dateCompare, hasComparison } = useDateRange({ timezone });
  const { t, labels, getErrorMessage } = useMessages();
  const { data, isLoading, isFetching, error } = useWebsiteStatsQuery({
    websiteId,
    compare: compareMode ? dateCompare?.compare : undefined,
  });

  const { pageviews, visitors, visits, bounces, totaltime, comparison } = data || {};
  const bounceRate = visits > 0 ? (Math.min(visits, bounces) / visits) * 100 : 0;
  const prevBounceRate =
    comparison?.visits > 0
      ? (Math.min(comparison.visits, comparison.bounces) / comparison.visits) * 100
      : 0;
  const avgDuration = visits > 0 ? totaltime / visits : 0;
  const prevAvgDuration = comparison?.visits > 0 ? comparison.totaltime / comparison.visits : 0;

  const metrics: WebsiteMetric[] | null = data
    ? [
        {
          value: visitors,
          label: t(labels.visitors),
          unitHint: 'Unique people',
          change: visitors - comparison.visitors,
          formatValue: formatLongNumber,
        },
        {
          value: visits,
          label: t(labels.visits),
          unitHint: 'Sessions started',
          change: visits - comparison.visits,
          formatValue: formatLongNumber,
        },
        {
          value: pageviews,
          label: t(labels.views),
          unitHint: 'Pageviews loaded',
          change: pageviews - comparison.pageviews,
          formatValue: formatLongNumber,
        },
        {
          label: t(labels.bounceRate),
          unitHint: 'Single-page visits',
          value: bounceRate,
          prev: prevBounceRate,
          change: bounceRate - prevBounceRate,
          formatValue: n => `${Math.round(+n)}%`,
          reverseColors: true,
        },
        {
          label: t(labels.visitDuration),
          unitHint: 'Average time per visit',
          value: avgDuration,
          prev: prevAvgDuration,
          change: avgDuration - prevAvgDuration,
          formatValue: n =>
            `${+n < 0 ? '-' : ''}${formatShortTime(Math.abs(~~n), ['m', 's'], ' ')}`,
        },
      ]
    : null;

  return (
    <LoadingPanel
      data={metrics}
      isLoading={isLoading}
      isFetching={isFetching}
      error={getErrorMessage(error)}
      minHeight="136px"
    >
      <MetricsBar style={{ fontVariantNumeric: 'tabular-nums' }}>
        {metrics?.map(({ label, unitHint, value, prev, change, formatValue, reverseColors }) => {
          return (
            <MetricCard
              key={label}
              value={value}
              previousValue={prev}
              label={label}
              change={change}
              formatValue={formatValue}
              reverseColors={reverseColors}
              showChange={!isAllTime && hasComparison}
              footer={
                <Text variant="bodySmall" color="secondary">
                  {unitHint}
                </Text>
              }
            />
          );
        })}
      </MetricsBar>
    </LoadingPanel>
  );
}
