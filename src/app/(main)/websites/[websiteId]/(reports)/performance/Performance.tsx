'use client';
import { Box, Combobox, Field, Stack, Text, useTheme2 } from '@grafana/ui';
import { colord } from 'colord';
import { useCallback, useMemo, useState } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import { Badge } from '@/components/common/Badge';
import { GridRow } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { ReportTabs } from '@/components/common/ReportTabs';
import {
  useBarDrillDown,
  useLocale,
  useMessages,
  usePerformanceChartQuery,
  usePerformanceMetricsQuery,
  usePerformanceStatsQuery,
} from '@/components/hooks';
import { ListTable } from '@/components/metrics/ListTable';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { renderDateLabels } from '@/lib/charts';
import { getSeriesColors } from '@/lib/colors';
import { WEB_VITALS_THRESHOLDS } from '@/lib/constants';
import { generateTimeSeries } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';
import styles from './Performance.module.css';

export interface PerformanceProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  unit: string;
}

const METRICS = ['lcp', 'inp', 'cls', 'fcp', 'ttfb'] as const;

const METRIC_LABELS: Record<string, string> = {
  lcp: 'Largest Contentful Paint',
  inp: 'Interaction to Next Paint',
  cls: 'Cumulative Layout Shift',
  fcp: 'First Contentful Paint',
  ttfb: 'Time to First Byte',
};

function formatMetricValue(metric: string, value: number): string {
  if (metric === 'cls') return value.toFixed(3);
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

const RATING_VARIANTS = {
  good: 'good',
  'needs-improvement': 'warning',
  poor: 'danger',
} as const;

function getRating(metric: string, value: number): keyof typeof RATING_VARIANTS {
  const threshold = WEB_VITALS_THRESHOLDS[metric as keyof typeof WEB_VITALS_THRESHOLDS];
  if (!threshold || value <= 0) return 'good';
  if (value <= threshold.good) return 'good';
  if (value <= threshold.poor) return 'needs-improvement';
  return 'poor';
}

function formatListCount(metric: string, value: number): string {
  return metric === 'cls' ? value.toFixed(3) : `${(value / 1000).toFixed(2)} s`;
}

/**
 * The metric whose data is on screen. While a newly selected metric loads, the previous
 * metric's data stays visible, so labels and formatting must follow it until the new data arrives.
 */
function useShownMetric(metric: string, isPlaceholderData: boolean) {
  const [shown, setShown] = useState(metric);
  if (!isPlaceholderData && shown !== metric) setShown(metric);
  return isPlaceholderData ? shown : metric;
}

const PERCENTILES = [
  { id: 'p50', label: 'p50 — Median' },
  { id: 'p75', label: 'p75 — 75th Percentile' },
  { id: 'p95', label: 'p95 — 95th Percentile' },
] as const;

export function Performance({ websiteId, startDate, endDate, unit }: PerformanceProps) {
  const [selectedMetric, setSelectedMetric] = useState<string>('lcp');
  const [selectedPercentile, setSelectedPercentile] = useState<'p50' | 'p75' | 'p95'>('p75');
  const { t, labels } = useMessages();
  const { locale, dateLocale } = useLocale();
  const handleBarClick = useBarDrillDown(unit, true);

  const queryParams = { websiteId, startDate, endDate, unit };
  const stats = usePerformanceStatsQuery(queryParams);
  const chart = usePerformanceChartQuery({ ...queryParams, metric: selectedMetric });
  const data = chart.data;
  const chartMetric = useShownMetric(selectedMetric, chart.isPlaceholderData);

  const theme = useTheme2();
  const seriesColors = useMemo(() => getSeriesColors(theme), [theme]);
  const chartData: any = useMemo(() => {
    if (!data?.chart) return { datasets: [] };

    const p50Color = colord(seriesColors[0]);
    const p75Color = colord(seriesColors[1]);
    const p95Color = colord(seriesColors[2]);

    return {
      datasets: [
        {
          label: 'p50',
          data: generateTimeSeries(
            data.chart.map((d: any) => ({ x: d.t, y: Number(d.p50) })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          type: 'line',
          borderColor: p50Color.alpha(0.8).toRgbString(),
          backgroundColor: p50Color.alpha(0.1).toRgbString(),
          borderWidth: 2,
          fill: false,
          tension: 0.3,
          pointRadius: 2,
        },
        {
          label: 'p75',
          data: generateTimeSeries(
            data.chart.map((d: any) => ({ x: d.t, y: Number(d.p75) })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          type: 'line',
          borderColor: p75Color.alpha(0.8).toRgbString(),
          backgroundColor: p75Color.alpha(0.1).toRgbString(),
          borderWidth: 2,
          fill: false,
          tension: 0.3,
          pointRadius: 2,
        },
        {
          label: 'p95',
          data: generateTimeSeries(
            data.chart.map((d: any) => ({ x: d.t, y: Number(d.p95) })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          type: 'line',
          borderColor: p95Color.alpha(0.8).toRgbString(),
          backgroundColor: p95Color.alpha(0.1).toRgbString(),
          borderWidth: 2,
          fill: false,
          tension: 0.3,
          pointRadius: 2,
        },
      ],
    };
  }, [seriesColors, data, startDate, endDate, unit]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  return (
    <Stack direction="column" gap={1.5}>
      <Box width="100%" maxWidth="280px">
        <Field label="Percentile" noMargin>
          <Combobox
            value={selectedPercentile}
            onChange={({ value }) => setSelectedPercentile(value)}
            options={PERCENTILES.map(({ id, label }) => ({ value: id, label }))}
          />
        </Field>
      </Box>
      <Stack direction="column" gap={1.5}>
        <LoadingPanel data={stats.data} isLoading={stats.isLoading} error={stats.error}>
          <MetricsBar>
            {METRICS.map(metric => {
              const value = Number(stats.data?.[metric]?.[selectedPercentile] || 0);
              const rating = getRating(metric, value);

              return (
                <MetricCard
                  key={metric}
                  value={value}
                  label={t(labels[metric]) || metric.toUpperCase()}
                  formatValue={(n: number) => formatMetricValue(metric, n)}
                  footer={
                    <Badge variant={RATING_VARIANTS[rating]}>
                      {t(labels[rating === 'needs-improvement' ? 'needsImprovement' : rating])}
                    </Badge>
                  }
                  onClick={() => setSelectedMetric(metric)}
                  selected={selectedMetric === metric}
                />
              );
            })}
          </MetricsBar>
        </LoadingPanel>
        <LoadingPanel data={chart.data} isLoading={chart.isLoading} error={chart.error}>
          <Panel>
            <Box display="flex" direction="column" gap={2} padding={2}>
              <Stack gap={0} justifyContent="space-between" alignItems="center">
                <Text weight="bold">{METRIC_LABELS[chartMetric]}</Text>
                <Stack gap={2}>
                  <span className={styles.sampleCount}>
                    <Text variant="bodySmall">
                      {t(labels.sampleSize)}: {formatLongNumber(stats.data?.count || 0)}
                    </Text>
                  </span>
                </Stack>
              </Stack>
              <BarChart
                chartData={chartData}
                minDate={startDate}
                maxDate={endDate}
                unit={unit}
                renderXLabel={renderXLabel}
                renderYLabel={(label: string) => {
                  const val = Number(label);
                  if (chartMetric === 'cls') return val.toFixed(2);
                  if (val >= 1000) return `${(val / 1000).toFixed(2)} s`;
                  return `${Math.round(val)} ms`;
                }}
                height="400px"
                onBarClick={handleBarClick}
              />
            </Box>
          </Panel>
        </LoadingPanel>
        <GridRow layout="two">
          <Panel>
            <Text element="h2">{t(labels.pages)}</Text>
            <ReportTabs
              aria-label={t(labels.pages)}
              items={[
                {
                  id: 'path',
                  label: t(labels.path),
                  content: (
                    <PerformanceMetricsTable
                      params={{ ...queryParams, metric: selectedMetric, type: 'path' }}
                      percentile={selectedPercentile}
                      renderLabel={({ label }: { label: string }) => <Text>{label}</Text>}
                    />
                  ),
                },
                {
                  id: 'title',
                  label: t(labels.pageTitle),
                  content: (
                    <PerformanceMetricsTable
                      params={{ ...queryParams, metric: selectedMetric, type: 'title' }}
                      percentile={selectedPercentile}
                      renderLabel={(row: any) => <MetricLabel type="title" data={row} />}
                    />
                  ),
                },
              ]}
            />
          </Panel>
          <Panel>
            <Text element="h2">{t(labels.environment)}</Text>
            <ReportTabs
              aria-label={t(labels.environment)}
              items={[
                {
                  id: 'device',
                  label: t(labels.device),
                  content: (
                    <PerformanceMetricsTable
                      params={{ ...queryParams, metric: selectedMetric, type: 'device' }}
                      percentile={selectedPercentile}
                      renderLabel={(row: any) => <MetricLabel type="device" data={row} />}
                    />
                  ),
                },
                {
                  id: 'browser',
                  label: t(labels.browser),
                  content: (
                    <PerformanceMetricsTable
                      params={{ ...queryParams, metric: selectedMetric, type: 'browser' }}
                      percentile={selectedPercentile}
                      renderLabel={(row: any) => <MetricLabel type="browser" data={row} />}
                    />
                  ),
                },
              ]}
            />
          </Panel>
        </GridRow>
      </Stack>
    </Stack>
  );
}

function PerformanceMetricsTable({
  params,
  percentile,
  renderLabel,
}: {
  params: Parameters<typeof usePerformanceMetricsQuery>[0];
  percentile: 'p50' | 'p75' | 'p95';
  renderLabel: (row: any) => React.ReactNode;
}) {
  const { t, labels } = useMessages();
  const { data, isLoading, isPlaceholderData, error } = usePerformanceMetricsQuery(params);
  const metric = useShownMetric(params.metric, isPlaceholderData);
  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      <ListTable
        metric={t(labels[metric]) || metric.toUpperCase()}
        showPercentage={false}
        formatCount={(n: number) => formatListCount(metric, n)}
        data={(data ?? [])
          .filter(row => Number(row[percentile]) > 0)
          .slice(0, 20)
          .map(row => ({ label: row.name, count: Number(row[percentile]), percent: 0 }))}
        renderLabel={renderLabel}
      />
    </LoadingPanel>
  );
}
