'use client';

import { Stack, Text, useTheme2 } from '@grafana/ui';
import { useMemo } from 'react';
import { PieChart } from '@/components/charts/PieChart';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { usePropertyValuesQuery } from '@/components/hooks';
import { ListTable } from '@/components/metrics/ListTable';
import { getSeriesColors } from '@/lib/colors';
import layout from '../ReportLayout.module.css';

interface LocalizationScreenProps {
  websiteId: string;
}

interface PropertyValue {
  value: string | null;
  total: number | string;
}

interface LocalizationMetric {
  title: string;
  description: string;
  propertyName: string;
  formatValue?: (value: string) => string;
}

export const LOCALIZATION_METRICS: LocalizationMetric[] = [
  {
    title: 'Preferred Language',
    description: 'The language selected in the user’s device preferences.',
    propertyName: 'TelemetryDeck.UserPreference.language',
  },
  {
    title: 'App Language',
    description: 'The language the app was running in when it sent the signal.',
    propertyName: 'TelemetryDeck.RunContext.language',
  },
  {
    title: 'Region',
    description: 'The configured device region reported by the SDK, not an IP-derived location.',
    propertyName: 'TelemetryDeck.UserPreference.region',
  },
  {
    title: 'Layout Direction',
    description: 'The interface direction reported by the SDK for each signal.',
    propertyName: 'TelemetryDeck.UserPreference.layoutDirection',
    formatValue: value =>
      (
        ({
          leftToRight: 'Left to right',
          rightToLeft: 'Right to left',
        }) as Record<string, string>
      )[value] ?? value,
  },
];

export default function LocalizationScreen({ websiteId }: LocalizationScreenProps) {
  return (
    <Stack direction="column" gap={3} minWidth={0}>
      <Stack direction="column">
        <Text element="h2">Localization</Text>
        <div style={{ maxWidth: '65ch' }}>
          <Text color="secondary">
            Compare the language, region, and layout settings reported by your app. Each card uses
            its own SDK field so these settings remain independent.
          </Text>
        </div>
      </Stack>

      <div className={layout.metrics}>
        {LOCALIZATION_METRICS.map(metric => (
          <LocalizationCard key={metric.propertyName} websiteId={websiteId} metric={metric} />
        ))}
      </div>
    </Stack>
  );
}

function LocalizationCard({
  websiteId,
  metric,
}: {
  websiteId: string;
  metric: LocalizationMetric;
}) {
  const query = usePropertyValuesQuery('event', websiteId, metric.propertyName);
  const rows = useMemo(
    () => normalizeValues(query.data, metric.formatValue),
    [query.data, metric.formatValue],
  );
  const mayHaveMoreValues = Array.isArray(query.data) && query.data.length >= 100;
  const tableRows = useMemo(() => {
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    return rows.map(row => ({
      ...row,
      percent: total ? (row.count / total) * 100 : 0,
    }));
  }, [rows]);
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
        renderEmpty={() => <NotReported propertyName={metric.propertyName} />}
        minHeight="290px"
        minWidth="0"
      >
        <div className={layout.localization}>
          <Stack direction="column" gap={0} minWidth={0}>
            <PieChart type="doughnut" chartData={chartData} height="230px" />
          </Stack>
          <Stack direction="column" gap={0} minWidth={0}>
            <ListTable title="Reported value" metric="Signals" itemCount={8} data={tableRows} />
          </Stack>
          {mayHaveMoreValues && (
            <div style={{ gridColumn: '1 / -1' }}>
              <Text color="secondary">Showing the 100 most frequently reported values.</Text>
            </div>
          )}
        </div>
      </LoadingPanel>
    </Panel>
  );
}

function NotReported({ propertyName }: { propertyName: string }) {
  return (
    <Stack direction="column" alignItems="center" justifyContent="center" minHeight="260px">
      <Text element="h2" variant="h4">
        Not reported in this range
      </Text>
      <Text color="secondary" textAlignment="center">
        No selected signal reported <code>{propertyName}</code>.
      </Text>
    </Stack>
  );
}

export function normalizeValues(
  values: PropertyValue[] | undefined,
  formatValue: (value: string) => string = value => value,
) {
  return (values ?? [])
    .flatMap(item => {
      const value = item.value?.trim();
      const count = Number(item.total);

      return value && Number.isFinite(count) && count > 0
        ? [{ label: formatValue(value), count }]
        : [];
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
