'use client';

import { Button, Text, useTheme2 } from '@grafana/ui';
import { useMemo } from 'react';
import { PieChart } from '@/components/charts/PieChart';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';
import { getSeriesColors } from '@/lib/colors';
import { formatLongNumber } from '@/lib/format';
import styles from './Screen.module.css';

const REPORTS = [
  { id: 'preferredContentSize', title: 'Preferred Content Size (Dynamic Type)' },
  { id: 'boldText', title: 'Bold Text' },
  { id: 'reduceMotion', title: 'Reduce Motion' },
  { id: 'reduceTransparency', title: 'Reduce Transparency' },
  { id: 'darkerSystemColors', title: 'Darker System Colors' },
  { id: 'differentiateWithoutColor', title: 'Differentiate Without Color' },
  { id: 'invertedColors', title: 'Inverted Colors' },
] as const;

interface AccessibilityValue {
  label: string;
  signals: number;
}

interface AccessibilityReport {
  id: (typeof REPORTS)[number]['id'];
  totalSignals: number;
  reportedSignals: number;
  values: AccessibilityValue[];
}

interface AccessibilityResponse {
  reports: AccessibilityReport[];
}

function AccessibilityCard({ title, report }: { title: string; report?: AccessibilityReport }) {
  const theme = useTheme2();
  const seriesColors = useMemo(() => getSeriesColors(theme), [theme]);
  const chartData = useMemo(() => {
    const chartValues =
      report?.values
        .map((value, index) => ({
          ...value,
          color: seriesColors[index % seriesColors.length],
        }))
        .filter(value => value.signals > 0) ?? [];

    return chartValues.length
      ? {
          labels: chartValues.map(value => value.label),
          datasets: [
            {
              data: chartValues.map(value => value.signals),
              backgroundColor: chartValues.map(value => value.color),
              borderWidth: 0,
            },
          ],
        }
      : null;
  }, [seriesColors, report]);

  return (
    <Panel className={styles.card} title={title}>
      {!report ? (
        <div
          className={styles.state}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text weight="bold">Report unavailable</Text>
          <Text color="secondary" textAlignment="center">
            This aggregate was not returned for the selected app.
          </Text>
        </div>
      ) : report.totalSignals === 0 ? (
        <div
          className={styles.state}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text weight="bold">No signals in this range</Text>
          <Text color="secondary" textAlignment="center">
            Change the date range or Test Mode scope to check another interval.
          </Text>
        </div>
      ) : (
        <>
          <div className={styles.breakdown}>
            {chartData && (
              <div className={styles.chart} aria-hidden="true">
                <PieChart type="doughnut" chartData={chartData} height="180px" />
              </div>
            )}
            <ul className={styles.legend} aria-label={`${title} breakdown`}>
              {report.values.map((value, index) => {
                const percent = report.totalSignals
                  ? (value.signals / report.totalSignals) * 100
                  : 0;
                return (
                  <li key={value.label} className={styles.legendRow}>
                    <span
                      className={styles.swatch}
                      style={{
                        backgroundColor: seriesColors[index % seriesColors.length],
                      }}
                      aria-hidden="true"
                    />
                    <span className={styles.label}>{value.label}</span>
                    <span className={styles.count}>
                      {formatLongNumber(value.signals)} · {percent.toFixed(1)}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className={styles.footer}>
            <Text color="secondary" variant="bodySmall">
              {formatLongNumber(report.reportedSignals)} of {formatLongNumber(report.totalSignals)}{' '}
              signals reported this setting
            </Text>
          </div>
        </>
      )}
    </Panel>
  );
}

export default function AccessibilityScreen({ websiteId }: { websiteId: string }) {
  const query = useAnalyticsQuery<AccessibilityResponse>(
    'app-reports/accessibility',
    { websiteId },
    { staleTime: 60_000 },
  );
  const reports = useMemo(
    () => new Map(query.data?.reports.map(report => [report.id, report])),
    [query.data],
  );

  return (
    <section className={styles.screen} aria-labelledby="accessibility-title">
      <div
        className={styles.header}
        style={{
          display: 'flex',
          gap: 16,
          alignItems: 'flex-start',
          justifyContent: 'space-between',
        }}
      >
        <div className={styles.intro} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Text element="h2" id="accessibility-title">
            Accessibility
          </Text>
          <Text color="secondary">
            Understand which accessibility settings were reported by signals from this app.
          </Text>
          <div className={styles.note}>
            <Text color="secondary" variant="bodySmall">
              These are aggregate signal counts, never individual user records. Not reported means
              the field was absent; it is not counted as Off.
            </Text>
          </div>
        </div>
        <Button
          icon="sync"
          size="sm"
          variant="secondary"
          fill="text"
          aria-label="Refresh accessibility reports"
          disabled={query.isFetching}
          onClick={() => query.refetch()}
        >
          Refresh
        </Button>
      </div>

      <LoadingPanel
        data={query.data?.reports}
        error={query.error}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.data}
        minHeight="24rem"
      >
        <div className={styles.grid}>
          {REPORTS.map(report => (
            <AccessibilityCard
              key={report.id}
              title={report.title}
              report={reports.get(report.id)}
            />
          ))}
        </div>
      </LoadingPanel>
    </section>
  );
}
