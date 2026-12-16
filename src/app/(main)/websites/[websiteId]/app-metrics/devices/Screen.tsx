'use client';

import { Stack, Text, useTheme2 } from '@grafana/ui';
import { useMemo } from 'react';
import { PieChart } from '@/components/charts/PieChart';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { ListTable } from '@/components/metrics/ListTable';
import { getSeriesColors } from '@/lib/colors';
import layout from '../ReportLayout.module.css';
import { DeviceMetricSkeleton, DevicesLayout, deviceMetrics } from '../ReportSkeleton';
import { useDevicesReport } from './useDevicesReport';

interface DevicesScreenProps {
  websiteId: string;
}

interface DeviceReportRow {
  label: string;
  count: number;
}

export interface DeviceReportValue {
  value: string | null;
  signals: number;
}

export interface DeviceReport {
  id: string;
  totalSignals: number;
  reportedSignals: number;
  values: DeviceReportValue[];
}

interface DeviceMetric {
  title: string;
  description: string;
  visualization: 'list' | 'donut';
  rows: DeviceReportRow[];
}

export default function DevicesScreen({ websiteId }: DevicesScreenProps) {
  const query = useDevicesReport(websiteId);
  const metrics = useMemo<DeviceMetric[]>(() => {
    const reports = query.data?.reports;
    return deviceMetrics.map(metric => ({
      ...metric,
      rows: normalizeDeviceReport(
        reports?.find(item => item.id === metric.id),
        ['screenWidths', 'screenHeights'].includes(metric.id)
          ? formatPoints
          : ['colorSchemes', 'orientations'].includes(metric.id)
            ? sentenceCase
            : undefined,
      ),
    }));
  }, [query.data]);

  return (
    <DevicesLayout>
      {metrics.map(metric => (
        <DeviceMetricCard key={metric.title} metric={metric} query={query} />
      ))}
    </DevicesLayout>
  );
}

function DeviceMetricCard({
  metric,
  query,
}: {
  metric: DeviceMetric;
  query: ReturnType<typeof useDevicesReport>;
}) {
  const rows = useMemo(() => {
    const total = metric.rows.reduce((sum, row) => sum + row.count, 0);
    return metric.rows.map(row => ({
      ...row,
      percent: total ? (row.count / total) * 100 : 0,
    }));
  }, [metric.rows]);
  const theme = useTheme2();
  const seriesColors = useMemo(() => getSeriesColors(theme), [theme]);
  const chartData = useMemo(
    () => ({
      labels: rows.map(row => row.label),
      datasets: [
        {
          data: rows.map(row => row.count),
          backgroundColor: seriesColors,
          borderWidth: 0,
        },
      ],
    }),
    [seriesColors, rows],
  );

  return (
    <Panel minHeight="390px" minWidth="0">
      <Stack direction="column" gap={0.5} minWidth={0}>
        <Text element="h2">{metric.title}</Text>
        <Text color="secondary">{metric.description}</Text>
      </Stack>
      <LoadingPanel
        data={rows}
        error={query.error}
        isLoading={query.isLoading}
        isFetching={query.isFetching}
        renderEmpty={() => <NotReported />}
        minHeight="290px"
        minWidth="0"
        loadingContent={<DeviceMetricSkeleton visualization={metric.visualization} />}
      >
        {metric.visualization === 'donut' ? (
          <div className={layout.devices}>
            <Stack direction="column" gap={0} minWidth={0}>
              <PieChart type="doughnut" chartData={chartData} height="230px" />
            </Stack>
            <Stack direction="column" gap={0} minWidth={0}>
              <ListTable title="Reported value" metric="Signals" itemCount={8} data={rows} />
            </Stack>
          </div>
        ) : (
          <ListTable title="Reported value" metric="Signals" itemCount={10} data={rows} />
        )}
      </LoadingPanel>
    </Panel>
  );
}

function NotReported() {
  return (
    <Stack direction="column" alignItems="center" justifyContent="center" minHeight="220px">
      <Text element="h2" variant="h4">
        Not reported in this range
      </Text>
      <Text color="secondary" textAlignment="center">
        No eligible signals were recorded for this dimension.
      </Text>
    </Stack>
  );
}

function formatPoints(value: string) {
  const points = Number(value);

  return Number.isFinite(points) && points > 0 ? `${points.toLocaleString()} pt` : value;
}

function sentenceCase(value: string) {
  if (value === 'Not reported') return value;
  return value ? `${value[0].toLocaleUpperCase()}${value.slice(1)}` : value;
}

export function normalizeDeviceReport(
  report: DeviceReport | undefined,
  formatValue: (value: string) => string = value => value,
): DeviceReportRow[] {
  return (report?.values ?? [])
    .flatMap(({ value, signals }) => {
      const label = value?.trim() || 'Not reported';
      const count = Number(signals);

      return Number.isFinite(count) && count > 0 ? [{ label: formatValue(label), count }] : [];
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
