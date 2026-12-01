'use client';

import { Button, Loading } from '@umami/react-zen';
import { useMemo } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';
import { formatLongNumber } from '@/lib/format';
import styles from './BoardTelemetryWidgets.module.css';
import { clampWidgetLimit, describeQueryError } from './eventFilters';

type AppReport =
  | 'versions'
  | 'overview'
  | 'devices'
  | 'retention'
  | 'event-types'
  | 'accessibility'
  | 'acquisition';
type VersionDimension = 'appVersion' | 'buildNumber' | 'sdkVersion';

interface CountRow {
  label: string;
  count: number;
}

export interface AppReportPanelProps {
  websiteId: string;
  report?: AppReport;
  dimension?: VersionDimension;
  deviceReportId?: string;
  accessibilityReportId?: string;
  limit?: number;
  isPreview?: boolean;
}

export function AppReportPanel({
  websiteId,
  report = 'versions',
  dimension = 'appVersion',
  deviceReportId = 'models',
  accessibilityReportId = 'preferredContentSize',
  limit = 10,
}: AppReportPanelProps) {
  const query = useAnalyticsQuery<any>(
    `app-reports/${report}`,
    {
      websiteId,
      ...(report === 'versions' ? { dimension } : {}),
    },
    { staleTime: 60_000 },
  );

  if (query.isLoading) {
    return (
      <div className={styles.state} role="status" aria-label={`Loading ${report} app report`}>
        <Loading icon="dots" placement="center" />
      </div>
    );
  }

  if (query.error) {
    const errorInfo = describeQueryError(query.error, `${report} report`);
    return (
      <EmptyPlaceholder
        minHeight="240px"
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

  if (!query.data) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title="No app report data"
        description="No report was returned for the selected scope."
      />
    );
  }

  const safeLimit = clampWidgetLimit(limit, 10, 100);

  switch (report) {
    case 'overview':
      return <OverviewReport data={query.data} limit={safeLimit} />;
    case 'devices':
      return (
        <SignalReport
          data={query.data}
          reportId={deviceReportId}
          title={DEVICE_REPORT_LABELS[deviceReportId] ?? 'Device metric'}
          limit={safeLimit}
        />
      );
    case 'accessibility':
      return (
        <SignalReport
          data={query.data}
          reportId={accessibilityReportId}
          title={ACCESSIBILITY_REPORT_LABELS[accessibilityReportId] ?? 'Accessibility metric'}
          limit={safeLimit}
        />
      );
    case 'event-types':
      return <EventTypesReport data={query.data} limit={safeLimit} />;
    case 'retention':
      return <RetentionReport data={query.data} limit={safeLimit} />;
    case 'acquisition':
      return <AcquisitionReport data={query.data} limit={safeLimit} />;
    default:
      return <VersionsReport data={query.data} dimension={dimension} limit={safeLimit} />;
  }
}

function VersionsReport({
  data,
  dimension,
  limit,
}: {
  data: any;
  dimension: VersionDimension;
  limit: number;
}) {
  const rows = (data.values ?? []).map((item: any) => ({
    label: item.value?.trim() || 'Not reported',
    count: Number(item.events) || 0,
  }));

  if (!rows.length || Number(data.totalEvents) === 0) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title="No version data"
        description="No eligible signals were recorded for the selected scope."
      />
    );
  }

  return (
    <div className={styles.widget}>
      <h3 className={styles.reportTitle}>{VERSION_LABELS[dimension]}</h3>
      <BarList rows={rows} total={Number(data.totalEvents) || 0} limit={limit} unit="events" />
      <div className={styles.coverage}>
        {formatLongNumber(Number(data.reportedEvents) || 0)} of{' '}
        {formatLongNumber(Number(data.totalEvents) || 0)} events reported a value
      </div>
    </div>
  );
}

function OverviewReport({ data, limit }: { data: any; limit: number }) {
  const summary = data.summary ?? {};
  const versions = toRows(data.dimensions?.appVersion, 'users');
  const builds = toRows(data.dimensions?.buildNumber, 'users');
  const retention =
    (data.retention ?? []).find((item: any) => item.day === 1) ?? data.retention?.[0];

  if (!data.summary) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title="No overview data"
        description="No eligible signals were recorded for the selected scope."
      />
    );
  }

  return (
    <div className={styles.widget}>
      <div className={styles.compactMetrics}>
        <MetricFact label="Identified users" value={summary.users} />
        <MetricFact label="Last hour" value={summary.usersLastHour} />
        <MetricFact label="Events" value={summary.events} />
      </div>
      <div className={styles.reportColumns}>
        <section>
          <h3 className={styles.reportTitle}>App Versions</h3>
          <BarList rows={versions} limit={Math.min(limit, 5)} unit="users" />
        </section>
        <section>
          <h3 className={styles.reportTitle}>Builds</h3>
          <BarList rows={builds} limit={Math.min(limit, 5)} unit="users" />
        </section>
      </div>
      <div className={styles.retentionSummary}>
        <span>Day retention</span>
        <strong>
          {retention?.percentage == null ? 'Not available' : `${retention.percentage.toFixed(1)}%`}
        </strong>
        {retention && (
          <span>
            {formatLongNumber(retention.returningUsers)} of{' '}
            {formatLongNumber(retention.eligibleUsers)} eligible users
          </span>
        )}
      </div>
    </div>
  );
}

function SignalReport({
  data,
  reportId,
  title,
  limit,
}: {
  data: any;
  reportId: string;
  title: string;
  limit: number;
}) {
  const report = data.reports?.find((item: any) => item.id === reportId);

  if (!report) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title={`${title} unavailable`}
        description="This aggregate was not returned for the selected app."
      />
    );
  }

  if (!report.values?.length || Number(report.totalSignals) === 0) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title={`No ${title.toLocaleLowerCase()} signals in this range`}
        description="No eligible signals were recorded for the selected scope."
      />
    );
  }

  const rows = report.values.map((item: any) => ({
    label: item.label ?? item.value?.trim() ?? 'Not reported',
    count: Number(item.signals) || 0,
  }));

  return (
    <div className={styles.widget}>
      <h3 className={styles.reportTitle}>{title}</h3>
      <BarList rows={rows} total={Number(report.totalSignals) || 0} limit={limit} unit="signals" />
      <div className={styles.coverage}>
        {formatLongNumber(Number(report.reportedSignals) || 0)} of{' '}
        {formatLongNumber(Number(report.totalSignals) || 0)} signals reported a value
      </div>
    </div>
  );
}

function EventTypesReport({ data, limit }: { data: any; limit: number }) {
  const rows = (data.data ?? data ?? []).slice(0, limit);

  if (!rows.length) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title="No event types in this range"
        description="No eligible signals were recorded for the selected scope."
      />
    );
  }

  return (
    <div className={styles.tableScroll} tabIndex={0} aria-label="Event types table">
      <table className={styles.reportTable}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Users</th>
            <th scope="col">Events</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row: any) => (
            <tr key={row.name}>
              <td title={row.name}>{row.name}</td>
              <td>{formatLongNumber(Number(row.users) || 0)}</td>
              <td>{formatLongNumber(Number(row.events) || 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RetentionReport({ data, limit }: { data: any; limit: number }) {
  const scope = { ...(data.range ?? {}), ...(data.scope ?? {}) };
  const daily = (data.series?.daily ?? []).map((item: any) => ({
    label: String(item.bucket).slice(0, 10),
    count: Number(item.returningUsers) || 0,
  }));
  const breakdown = (data.breakdowns?.device ?? data.breakdowns?.platform ?? []).map(
    (item: any) => ({
      label: item.name,
      count: Number(item.users) || 0,
    }),
  );

  if (Number(scope.totalSignals) === 0) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title="No retention signals in this range"
        description="No eligible signals were recorded for the selected scope."
      />
    );
  }

  return (
    <div className={styles.widget}>
      <div className={styles.compactMetrics}>
        <MetricFact label="Returning users" value={scope.returningUsers} />
        <MetricFact label="Identified signals" value={scope.identifiedSignals} />
        <MetricFact label="Total signals" value={scope.totalSignals} />
      </div>
      <div className={styles.reportColumns}>
        <section>
          <h3 className={styles.reportTitle}>Daily returning users</h3>
          <BarList rows={daily} limit={limit} unit="users" />
        </section>
        <section>
          <h3 className={styles.reportTitle}>Top return breakdown</h3>
          <BarList rows={breakdown} limit={Math.min(limit, 5)} unit="users" />
        </section>
      </div>
    </div>
  );
}

function AcquisitionReport({ data, limit }: { data: any; limit: number }) {
  const range = data.range ?? {};
  const platforms = toRows(data.breakdowns?.platform, 'users');
  const devices = toRows(data.breakdowns?.device, 'users');
  const daily = (data.series?.daily ?? []).slice(-Math.min(limit, 7));

  if (Number(range.totalSignals) === 0) {
    return (
      <EmptyPlaceholder
        minHeight="240px"
        title="No acquisition signals in this range"
        description="No eligible signals were recorded for the selected scope."
      />
    );
  }

  return (
    <div className={styles.widget}>
      <div className={styles.compactMetrics}>
        <MetricFact label="Total signals" value={range.totalSignals} />
        <MetricFact label="Identified signals" value={range.identifiedSignals} />
        <MetricFact
          label="Identity coverage"
          value={
            range.totalSignals
              ? `${((range.identifiedSignals / range.totalSignals) * 100).toFixed(1)}%`
              : 'Not available'
          }
        />
      </div>
      <div className={styles.reportColumns}>
        <section>
          <h3 className={styles.reportTitle}>Platforms</h3>
          <BarList rows={platforms} limit={Math.min(limit, 5)} unit="users" />
        </section>
        <section>
          <h3 className={styles.reportTitle}>Devices</h3>
          <BarList rows={devices} limit={Math.min(limit, 5)} unit="users" />
        </section>
      </div>
      <div className={styles.tableScroll} tabIndex={0} aria-label="Daily acquisition table">
        <table className={styles.reportTable}>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Active users</th>
              <th scope="col">New users</th>
            </tr>
          </thead>
          <tbody>
            {daily.map((row: any) => (
              <tr key={row.bucket}>
                <td>{String(row.bucket).slice(0, 10)}</td>
                <td>{formatLongNumber(Number(row.activeUsers) || 0)}</td>
                <td>{formatLongNumber(Number(row.newUsers) || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BarList({
  rows,
  total,
  limit,
  unit,
}: {
  rows: CountRow[];
  total?: number;
  limit: number;
  unit: string;
}) {
  const visible = useMemo(
    () =>
      rows
        .filter(row => row.count > 0)
        .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
        .slice(0, limit),
    [rows, limit],
  );
  const denominator = useMemo(
    () => total ?? rows.reduce((sum, row) => sum + row.count, 0),
    [total, rows],
  );

  if (!visible.length) {
    return <div className={styles.inlineEmpty}>No reported values</div>;
  }

  return (
    <div className={styles.barList}>
      {visible.map(row => {
        const percent = denominator ? (row.count / denominator) * 100 : 0;
        const barWidth = Math.min(100, Math.max(0, percent));
        return (
          <div className={styles.barRow} key={row.label}>
            <div className={styles.barHeader}>
              <span className={styles.truncate} title={row.label}>
                {row.label}
              </span>
              <strong className={styles.numeric}>
                {formatLongNumber(row.count)} {unit} · {percent.toFixed(1)}%
              </strong>
            </div>
            <div
              className={styles.track}
              role="progressbar"
              aria-label={`${row.label}: ${row.count} ${unit}`}
              aria-valuemin={0}
              aria-valuemax={Math.max(denominator, 1)}
              aria-valuenow={row.count}
            >
              <span className={styles.bar} style={{ width: `${barWidth}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MetricFact({ label, value }: { label: string; value: number | string | undefined }) {
  return (
    <div className={styles.metricFact}>
      <span>{label}</span>
      <strong>{typeof value === 'number' ? formatLongNumber(value) : (value ?? '—')}</strong>
    </div>
  );
}

function toRows(values: any[] = [], countKey: string): CountRow[] {
  return values.map(item => ({
    label: item.value ?? item.name ?? item.label ?? 'Not reported',
    count: Number(item[countKey]) || 0,
  }));
}

const VERSION_LABELS: Record<VersionDimension, string> = {
  appVersion: 'App Versions',
  buildNumber: 'Build Numbers',
  sdkVersion: 'SDK Versions',
};

const DEVICE_REPORT_LABELS: Record<string, string> = {
  models: 'Device Models',
  systemVersions: 'System Versions',
  types: 'Device Types',
  platforms: 'Platforms',
  screenWidths: 'Screen Widths',
  screenHeights: 'Screen Heights',
  colorSchemes: 'Color Schemes',
  orientations: 'Orientations',
};

const ACCESSIBILITY_REPORT_LABELS: Record<string, string> = {
  preferredContentSize: 'Preferred Content Size',
  boldText: 'Bold Text',
  reduceMotion: 'Reduce Motion',
  reduceTransparency: 'Reduce Transparency',
  darkerSystemColors: 'Darker System Colors',
  differentiateWithoutColor: 'Differentiate Without Color',
  invertedColors: 'Inverted Colors',
};
