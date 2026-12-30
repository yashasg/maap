'use client';

import { Box, Button, Stack, Text, useTheme2 } from '@grafana/ui';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import { LinkButton } from '@/components/common/LinkButton';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { PageHeader } from '@/components/common/PageHeader';
import { useDateParameters, useLocale, usePropertySeriesQuery } from '@/components/hooks';
import { ExternalLink } from '@/components/icons';
import { ListTable } from '@/components/metrics/ListTable';
import { renderDateLabels } from '@/lib/charts';
import { getSeriesColors } from '@/lib/colors';
import { generateTimeSeries } from '@/lib/date';
import type { EventPropertySeriesPoint } from '@/lib/types';
import layout from '../ReportLayout.module.css';

const ERROR_EVENT = 'TelemetryDeck.Error.occurred';
const ERROR_ID_PROPERTY = 'TelemetryDeck.Error.id';
const ERROR_DOCUMENTATION = 'https://telemetrydeck.com/docs/articles/preset-errors/';

const ERROR_REPORTS = [
  { key: 'overall', label: 'Errors (overall)' },
  { key: 'thrown-exception', label: 'Thrown Exception Errors' },
  { key: 'user-input', label: 'User Input Errors' },
  { key: 'app-state', label: 'App State Errors' },
] as const;

type ErrorCategory = (typeof ERROR_REPORTS)[number]['key'];

export function buildErrorReport(
  rows: EventPropertySeriesPoint[] = [],
  category: ErrorCategory = 'overall',
) {
  const frequency = new Map<string, number>();
  const history = new Map<string, number>();

  for (const row of rows) {
    if ((row.category ?? 'overall') !== category) continue;
    const count = Number(row.y);
    if (!row.x || !row.t || !Number.isFinite(count) || count <= 0) continue;
    frequency.set(row.x, (frequency.get(row.x) ?? 0) + count);
    history.set(row.t, (history.get(row.t) ?? 0) + count);
  }

  const total = [...frequency.values()].reduce((sum, count) => sum + count, 0);

  return {
    total,
    frequency: [...frequency]
      .map(([label, count]) => ({
        label,
        count,
        percent: total ? (count / total) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    history: [...history].map(([x, y]) => ({ x, y })).sort((a, b) => a.x.localeCompare(b.x)),
  };
}

export default function ErrorsScreen({ websiteId }: { websiteId: string }) {
  const query = usePropertySeriesQuery('event', websiteId, ERROR_ID_PROPERTY, [], ERROR_EVENT, {
    errorCategories: true,
  });

  return (
    <Stack direction="column" gap={2} minWidth={0}>
      <PageHeader
        title="Errors"
        description="Find the native app errors reported most often and see when they occurred."
        showBorder={false}
      >
        <Stack wrap="wrap">
          <Button
            icon="sync"
            variant="secondary"
            fill="text"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {query.isFetching ? 'Refreshing' : 'Refresh'}
          </Button>
          <LinkButton href={ERROR_DOCUMENTATION} target="_blank" asAnchor variant="outline">
            <ExternalLink size={16} aria-hidden />
            Open documentation
          </LinkButton>
        </Stack>
      </PageHeader>

      <div style={{ maxWidth: '65ch' }}>
        <Text color="secondary">
          Overall includes every <strong>{ERROR_EVENT}</strong> signal with a stored error ID,
          including uncategorized errors. Category reports use the SDK values{' '}
          <strong>thrown-exception</strong>, <strong>user-input</strong>, and{' '}
          <strong>app-state</strong>. Browser JavaScript issue reports are not included.
        </Text>
      </div>

      <Stack direction="column" gap={3}>
        {ERROR_REPORTS.map(({ key, label }) => (
          <ErrorReportPair key={key} category={key} label={label} query={query} />
        ))}
      </Stack>
    </Stack>
  );
}

function ErrorReportPair({
  category,
  label,
  query,
}: {
  category: ErrorCategory;
  label: string;
  query: ReturnType<typeof usePropertySeriesQuery>;
}) {
  const { startAt, endAt, unit } = useDateParameters();
  const { locale, dateLocale } = useLocale();
  const startDate = useMemo(() => new Date(startAt), [startAt]);
  const endDate = useMemo(() => new Date(endAt), [endAt]);
  const report = useMemo(() => buildErrorReport(query.data, category), [query.data, category]);
  const renderXLabel = useCallback(renderDateLabels(unit, locale), [locale, unit]);
  const theme = useTheme2();
  const seriesColors = useMemo(() => getSeriesColors(theme), [theme]);
  const chartData = useMemo(
    () => ({
      datasets: [
        {
          label: 'occurrences',
          data: generateTimeSeries(report.history, startDate, endDate, unit, dateLocale),
          backgroundColor: seriesColors[0],
          borderColor: seriesColors[0],
          borderWidth: 1,
        },
      ],
    }),
    [seriesColors, dateLocale, endDate, report.history, startDate, unit],
  );
  const emptyMessage = `No ${label.toLowerCase()} with a stored error ID were reported in this range.`;

  return (
    <section aria-label={`${label} reports`}>
      <div className={layout.errors}>
        <ReportPanel
          title={`Most Frequent ${label}`}
          total={report.total}
          query={query}
          emptyMessage={emptyMessage}
        >
          <ListTable
            data={report.frequency}
            title="Error ID"
            metric="Occurrences"
            animate={false}
            virtualize={report.frequency.length > 10}
            itemCount={10}
          />
        </ReportPanel>

        <ReportPanel
          title={`History of ${label}`}
          total={report.total}
          query={query}
          emptyMessage={emptyMessage}
        >
          <BarChart
            chartData={chartData}
            minDate={startDate}
            maxDate={endDate}
            unit={unit}
            renderXLabel={renderXLabel}
            height="280px"
          />
        </ReportPanel>
      </div>
    </section>
  );
}

function ReportPanel({
  title,
  total,
  query,
  emptyMessage,
  children,
}: {
  title: string;
  total: number;
  query: ReturnType<typeof usePropertySeriesQuery>;
  emptyMessage: string;
  children: React.ReactNode;
}) {
  const theme = useTheme2();
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: '0',
        minHeight: '360px',
        overflow: 'hidden',
        backgroundColor: theme.colors.background.primary,
        border: `1px solid ${theme.colors.border.weak}`,
        borderRadius: theme.shape.radius.default,
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 16,
          borderBottom: `1px solid ${theme.colors.border.weak}`,
        }}
      >
        <Text weight="bold">{title}</Text>
        {!query.isLoading && !query.error && (
          <div style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
            <Text color="secondary" variant="bodySmall">
              {total.toLocaleString()} {total === 1 ? 'occurrence' : 'occurrences'}
            </Text>
          </div>
        )}
      </div>
      <LoadingPanel
        data={query.data}
        isEmpty={total === 0}
        error={query.error}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.data}
        minHeight="300px"
        padding="4"
        renderEmpty={() => (
          <Box
            display="flex"
            direction="column"
            gap={0}
            alignItems="center"
            justifyContent="center"
            minHeight="280px"
            padding={2}
          >
            <Text color="secondary" textAlignment="center">
              {emptyMessage}
            </Text>
          </Box>
        )}
      >
        {children}
      </LoadingPanel>
    </div>
  );
}
