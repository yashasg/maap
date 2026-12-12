'use client';

import { Button, Heading, Icon, Text } from '@umami/react-zen';
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { useDateParameters, useNavigation } from '@/components/hooks';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';
import { useAppSettingsQuery } from '@/components/hooks/queries/useAppSettingsQuery';
import { RefreshCw } from '@/components/icons';
import {
  APP_COLOR_PALETTES,
  APP_COLOR_SCHEMES,
  type AppSettings,
  DEFAULT_APP_SETTINGS,
  OVERVIEW_LAYOUTS,
} from '@/lib/app-settings';
import { formatLongNumber } from '@/lib/format';
import { OverviewSkeleton } from '../ReportSkeleton';
import styles from './Overview.module.css';

interface BreakdownValue {
  value: string;
  users: number;
}

interface AppOverviewData {
  identity: 'clientUser';
  range: {
    startAt: string;
    endAt: string;
    timezone: string;
  };
  summary: {
    users: number;
    usersLastHour: number;
    events: number;
    errors: number | null;
    mostUsedSdk: string | null;
  };
  dailyUsers: Array<{ x: string; y: number }>;
  retention: Array<{
    day: number;
    eligibleUsers: number;
    returningUsers: number;
    percentage: number | null;
  }>;
  dimensions: {
    sdkName: BreakdownValue[];
    sdkVersion: BreakdownValue[];
    appVersion: BreakdownValue[];
    buildNumber: BreakdownValue[];
    systemVersion: BreakdownValue[];
  };
}

type DisplaySettings = Pick<AppSettings, 'overviewLayout' | 'colorScheme'>;

function readCachedSettings(websiteId: string): DisplaySettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`maap:app-settings:${websiteId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      OVERVIEW_LAYOUTS.includes(parsed?.overviewLayout) &&
      APP_COLOR_SCHEMES.includes(parsed?.colorScheme)
    ) {
      return {
        overviewLayout: parsed.overviewLayout,
        colorScheme: parsed.colorScheme,
      };
    }
  } catch {
    // Ignore storage read failures in restricted environments.
  }
  return null;
}

function writeCachedSettings(websiteId: string, settings: DisplaySettings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`maap:app-settings:${websiteId}`, JSON.stringify(settings));
  } catch {
    // Ignore storage write failures in restricted environments.
  }
}

function formatDate(value: string) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

function formatScopeDate(iso: string, timezone: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      timeZone: timezone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }
}

function identityUnit(count: number) {
  return count === 1 ? 'app identity' : 'app identities';
}

function ScopeTag({ testMode }: { testMode: boolean }) {
  return (
    <span className={styles.scopeTag} data-scope={testMode ? 'test' : 'release'}>
      {testMode ? 'Test data' : 'Release data'}
    </span>
  );
}

function DailyUsersChart({ values }: { values: Array<{ x: string; y: number }> }) {
  const chartId = useId();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const max = Math.max(1, ...values.map(value => value.y));
  const yTicks = Array.from(new Set([0, 0.25, 0.5, 0.75, 1].map(ratio => Math.round(max * ratio))));
  const points = values.map((value, index) => ({
    ...value,
    xPct: values.length <= 1 ? 50 : (index / (values.length - 1)) * 100,
    yPct: (value.y / max) * 100,
  }));
  const activeIndex = points.findIndex(point => point.x === selectedDate);
  const activePoint = activeIndex >= 0 ? points[activeIndex] : null;
  const line = points
    .map(({ xPct, yPct }, index) => `${index ? 'L' : 'M'} ${xPct} ${100 - yPct}`)
    .join(' ');
  const area =
    points.length > 1 ? `${line} L ${points.at(-1)?.xPct} 100 L ${points[0].xPct} 100 Z` : '';
  const labelIndexes = Array.from(
    new Set([0, Math.floor((values.length - 1) / 2), values.length - 1]),
  ).filter(index => index >= 0);

  const selectNearestPoint = (event: PointerEvent<HTMLDivElement>) => {
    if (!points.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) {
      setSelectedDate(points[0].x);
      return;
    }
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const index = points.length <= 1 ? 0 : Math.round(ratio * (points.length - 1));
    setSelectedDate(points[index].x);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!points.length) return;
    const current = activeIndex >= 0 ? activeIndex : 0;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedDate(points[Math.min(points.length - 1, current + 1)].x);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedDate(points[Math.max(0, current - 1)].x);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSelectedDate(points[0].x);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSelectedDate(points[points.length - 1].x);
    } else if (event.key === 'Escape') {
      setSelectedDate(null);
    }
  };

  return (
    <div className={styles.chart}>
      <div className={styles.chartBody}>
        <div className={styles.yAxis} aria-hidden="true">
          {yTicks.map(tick => (
            <span
              key={tick}
              className={styles.yAxisLabel}
              style={{ bottom: `${(tick / max) * 100}%` }}
            >
              {formatLongNumber(tick)}
            </span>
          ))}
        </div>
        <div
          className={styles.chartPlot}
          role="listbox"
          tabIndex={0}
          aria-label="Daily active app identities"
          aria-activedescendant={activePoint ? `${chartId}-point-${activePoint.x}` : undefined}
          aria-describedby={`${chartId}-help`}
          onFocus={() => {
            if (!activePoint && points.length) setSelectedDate(points[0].x);
          }}
          onBlur={() => setSelectedDate(null)}
          onKeyDown={handleKeyDown}
          onPointerDown={selectNearestPoint}
          onPointerMove={selectNearestPoint}
          onPointerLeave={() => setSelectedDate(null)}
        >
          {/* ponytail: SVG stretches only area/line/gridlines; HTML renders crisp text & round dots */}
          <svg
            className={styles.chartSvg}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {yTicks.map(tick => {
              const y = 100 - (tick / max) * 100;
              return <line key={tick} className={styles.gridLine} x1={0} x2={100} y1={y} y2={y} />;
            })}
            {area && <path className={styles.area} d={area} />}
            {line && <path className={styles.line} d={line} />}
          </svg>
          {points.map(point => {
            const label = `${formatDate(point.x)}: ${formatLongNumber(point.y)} ${identityUnit(point.y)}`;
            const isActive = activePoint?.x === point.x;
            return (
              <div
                key={point.x}
                id={`${chartId}-point-${point.x}`}
                role="option"
                aria-selected={isActive}
                aria-label={label}
                className={styles.point}
                style={{ left: `${point.xPct}%`, bottom: `${point.yPct}%` }}
                data-active={isActive ? 'true' : undefined}
              />
            );
          })}
          {activePoint && (
            <div
              className={styles.chartTooltip}
              role="status"
              aria-live="polite"
              style={{ left: `${activePoint.xPct}%`, bottom: `${activePoint.yPct}%` }}
              data-align={
                activePoint.xPct < 15 ? 'start' : activePoint.xPct > 85 ? 'end' : 'center'
              }
            >
              {formatDate(activePoint.x)}:{' '}
              <strong>
                {formatLongNumber(activePoint.y)} {identityUnit(activePoint.y)}
              </strong>
            </div>
          )}
        </div>
        <div className={styles.xAxis} aria-hidden="true">
          {labelIndexes.map(index => {
            const point = points[index];
            if (!point) return null;
            const align =
              values.length === 1 || (index > 0 && index < values.length - 1)
                ? styles.xLabelCenter
                : index === 0
                  ? styles.xLabelStart
                  : styles.xLabelEnd;
            return (
              <span
                key={point.x}
                className={`${styles.xAxisLabel} ${align}`}
                style={{ left: `${point.xPct}%` }}
              >
                {formatDate(point.x)}
              </span>
            );
          })}
        </div>
      </div>
      {!values.some(value => value.y > 0) && (
        <div className={styles.chartEmpty}>No app identity activity in this period</div>
      )}
      <p id={`${chartId}-help`} className={styles.chartHelp}>
        Use Left, Right, Home, or End keys to inspect daily values.
      </p>
      <details className={styles.chartTableDetails}>
        <summary>View daily data table</summary>
        <table className={styles.chartTable}>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Active app identities</th>
            </tr>
          </thead>
          <tbody>
            {values.map(point => (
              <tr key={point.x}>
                <td>{formatDate(point.x)}</td>
                <td>{formatLongNumber(point.y)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Fact({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      <strong className={styles.factValue}>{value}</strong>
      {detail && <span className={styles.factDetail}>{detail}</span>}
    </div>
  );
}

function SegmentedControl({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className={styles.segmented} role="group" aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Breakdown({ values, total }: { values: BreakdownValue[]; total: number }) {
  if (!values.length || total === 0) {
    return <div className={styles.empty}>No app identity data for this period</div>;
  }

  return (
    <div className={styles.breakdown}>
      {values.slice(0, 5).map(item => {
        const percentage = (item.users / total) * 100;
        return (
          <div className={styles.breakdownRow} key={item.value}>
            <div className={styles.breakdownLabel}>
              <span title={item.value}>{item.value}</span>
              <strong>
                {formatLongNumber(item.users)} {identityUnit(item.users)} · {percentage.toFixed(1)}%
                of selected range
              </strong>
            </div>
            <div className={styles.track}>
              <span style={{ width: `${percentage}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function systemVersionLabel(value: string, mode: 'major' | 'minor') {
  if (value === 'Unknown') return value;
  const match = value.match(/^(.*?)(\d+)(?:\.(\d+))?/);
  if (!match) return value;
  const platform = match[1].trim();
  const version = mode === 'minor' && match[3] ? `${match[2]}.${match[3]}` : match[2];
  return `${platform} ${version}`.trim();
}

function aggregateSystemVersions(values: BreakdownValue[], mode: 'major' | 'minor') {
  const totals = new Map<string, number>();
  for (const item of values) {
    const label = systemVersionLabel(item.value, mode);
    totals.set(label, (totals.get(label) ?? 0) + item.users);
  }
  return [...totals.entries()]
    .map(([value, users]) => ({ value, users }))
    .sort((a, b) => b.users - a.users || a.value.localeCompare(b.value));
}

export default function Screen({ websiteId }: { websiteId: string }) {
  const { query: navQuery } = useNavigation();
  const { startDate, endDate, timezone } = useDateParameters();
  const testMode =
    navQuery.testMode === 'true' || navQuery.tag === 'test' || navQuery.tag === 'eq.test';

  const query = useAnalyticsQuery<AppOverviewData>(
    'app-reports/overview',
    { websiteId },
    { staleTime: 60_000 },
  );
  const settingsQuery = useAppSettingsQuery(websiteId, { staleTime: 60_000 });
  const [appMode, setAppMode] = useState<'versions' | 'builds'>('versions');
  const [systemMode, setSystemMode] = useState<'major' | 'minor'>('major');

  const cachedSettings = useMemo(() => readCachedSettings(websiteId), [websiteId]);

  useEffect(() => {
    if (settingsQuery.data) {
      writeCachedSettings(websiteId, {
        overviewLayout: settingsQuery.data.overviewLayout,
        colorScheme: settingsQuery.data.colorScheme,
      });
    }
  }, [websiteId, settingsQuery.data]);

  const data = query.data;
  // ponytail: reuse last persisted display settings while loading to prevent layout/accent shift
  const settings = settingsQuery.data
    ? settingsQuery.data
    : settingsQuery.error
      ? DEFAULT_APP_SETTINGS
      : (cachedSettings ?? DEFAULT_APP_SETTINGS);
  const palette = APP_COLOR_PALETTES[settings.colorScheme];
  const systemVersions = useMemo(
    () => aggregateSystemVersions(data?.dimensions.systemVersion ?? [], systemMode),
    [data?.dimensions.systemVersion, systemMode],
  );

  const scopeSummary = [
    [formatScopeDate(startDate, timezone), formatScopeDate(endDate, timezone)]
      .filter(Boolean)
      .join('–'),
    timezone,
    testMode ? 'Test data' : 'Release data',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      className={`${styles.screen} ${
        settings.overviewLayout === 'website' ? styles.websiteLayout : ''
      }`}
      style={
        {
          '--overview-palette-accent': palette[0],
          '--overview-palette-accent-soft': palette[1] ?? palette[0],
        } as CSSProperties
      }
      data-overview-layout={settings.overviewLayout}
      data-color-scheme={settings.colorScheme}
      data-scope={testMode ? 'test' : 'release'}
      aria-label="Overview"
    >
      {settingsQuery.error && !settingsQuery.isLoading && (
        <div className={styles.settingsNotice} role="status">
          <span>Using default display; settings unavailable.</span>
          <Button
            size="sm"
            variant="quiet"
            isDisabled={settingsQuery.isFetching}
            onPress={() => settingsQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      )}

      {query.error && !query.isLoading && !data ? (
        <Panel className={styles.errorPanel} role="alert">
          <Heading size="base">Couldn’t load Overview</Heading>
          <p className={styles.errorScope}>Selected scope: {scopeSummary}</p>
          <p className={styles.errorCauses}>
            The analytics service may be temporarily unavailable, your session may have expired, or
            the selected date range timed out.
          </p>
          <Button isDisabled={query.isFetching} onPress={() => query.refetch()}>
            Retry
          </Button>
        </Panel>
      ) : (
        <LoadingPanel
          data={data}
          isLoading={query.isLoading}
          isFetching={query.isFetching && !data}
          minHeight="32rem"
          loadingContent={<OverviewSkeleton />}
        >
          {data && (
            <>
              <Panel className={styles.dailyPanel}>
                <div className={styles.panelHeading}>
                  <div>
                    <div className={styles.panelTitleRow}>
                      <Heading size="base">Daily Active App Identities</Heading>
                      <ScopeTag testMode={testMode} />
                    </div>
                    <Text color="muted" size="sm">
                      Distinct clientUser IDs reported by the SDK per calendar day in{' '}
                      {data.range.timezone}
                    </Text>
                  </div>
                  <div className={styles.panelMeta}>
                    <Text color="muted" size="sm">
                      {formatDate(data.dailyUsers[0]?.x ?? '')} –{' '}
                      {formatDate(data.dailyUsers.at(-1)?.x ?? '')}
                    </Text>
                    <Button
                      size="sm"
                      variant="quiet"
                      aria-label="Refresh overview"
                      isDisabled={query.isFetching}
                      onPress={() => query.refetch()}
                    >
                      <Icon>
                        <RefreshCw />
                      </Icon>
                      Refresh
                    </Button>
                  </div>
                </div>
                <DailyUsersChart values={data.dailyUsers} />
              </Panel>

              <div className={styles.metricStrip}>
                <Fact
                  label="App identities in the last hour"
                  value={formatLongNumber(data.summary.usersLastHour)}
                  detail="Rolling 60 minutes · distinct clientUser IDs"
                />
                <Fact
                  label="Total app identities"
                  value={formatLongNumber(data.summary.users)}
                  detail="Distinct clientUser IDs in selected range"
                />
                <Fact
                  label="Events"
                  value={formatLongNumber(data.summary.events)}
                  detail="All SDK signals (lifecycle, custom, and error) in selected range"
                />
              </div>

              <div className={styles.detailGrid}>
                <Panel className={styles.detailPanel}>
                  <div className={styles.panelHeading}>
                    <div>
                      <div className={styles.panelTitleRow}>
                        <Heading size="base">App Identity Retention</Heading>
                        <ScopeTag testMode={testMode} />
                      </div>
                      <Text color="muted" size="sm">
                        New app identities returning on the exact day; cohorts are eligible only
                        when first-seen day + N falls inside the selected range.
                      </Text>
                    </div>
                  </div>
                  <div className={styles.retention}>
                    {data.retention.map(item => (
                      <div className={styles.retentionRow} key={item.day}>
                        <div className={styles.retentionLabel}>
                          <span>Day {item.day}</span>
                          <strong>
                            {item.eligibleUsers > 0 && item.percentage != null
                              ? `${formatLongNumber(item.returningUsers)} of ${formatLongNumber(item.eligibleUsers)} identities returned · ${item.percentage.toFixed(1)}%`
                              : '0 eligible identities · —'}
                          </strong>
                        </div>
                        <div className={styles.track}>
                          <span style={{ width: `${item.percentage ?? 0}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  {!data.retention.some(item => item.eligibleUsers > 0) && (
                    <div className={styles.empty}>
                      The selected range has no app identity cohort old enough to measure.
                    </div>
                  )}
                </Panel>

                <Panel className={styles.detailPanel}>
                  <div className={styles.panelHeading}>
                    <div className={styles.panelTitleRow}>
                      <Heading size="base">App Versions</Heading>
                      <ScopeTag testMode={testMode} />
                    </div>
                    <SegmentedControl
                      label="App version grouping"
                      value={appMode}
                      options={[
                        { value: 'versions', label: 'Versions' },
                        { value: 'builds', label: 'Builds' },
                      ]}
                      onChange={value => setAppMode(value as 'versions' | 'builds')}
                    />
                  </div>
                  <Breakdown
                    total={data.summary.users}
                    values={
                      appMode === 'versions'
                        ? data.dimensions.appVersion
                        : data.dimensions.buildNumber
                    }
                  />
                </Panel>

                <Panel className={styles.detailPanel}>
                  <div className={styles.panelHeading}>
                    <div className={styles.panelTitleRow}>
                      <Heading size="base">System Versions</Heading>
                      <ScopeTag testMode={testMode} />
                    </div>
                    <SegmentedControl
                      label="System version grouping"
                      value={systemMode}
                      options={[
                        { value: 'major', label: 'Major' },
                        { value: 'minor', label: 'Minor' },
                      ]}
                      onChange={value => setSystemMode(value as 'major' | 'minor')}
                    />
                  </div>
                  <Breakdown total={data.summary.users} values={systemVersions} />
                </Panel>
              </div>
            </>
          )}
        </LoadingPanel>
      )}
    </section>
  );
}
