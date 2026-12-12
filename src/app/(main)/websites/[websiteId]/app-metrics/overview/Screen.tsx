'use client';

import { Button, Heading, Icon, Text } from '@umami/react-zen';
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { useDateParameters, useDateRange, useNavigation } from '@/components/hooks';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';
import { useAppSettingsQuery } from '@/components/hooks/queries/useAppSettingsQuery';
import { useWebsiteAnnotationsQuery } from '@/components/hooks/queries/useWebsiteAnnotationsQuery';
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
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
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

interface TimelineAnnotation {
  id: string;
  dateKey: string;
  note: string;
}

function toLocalDateKey(iso: string, timezone: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: timezone,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function formatPeriodRange(start?: string, end?: string) {
  if (!start && !end) return '';
  const first = formatDate(start ?? '');
  const last = formatDate(end ?? '');
  return first === last ? first : `${first} – ${last}`;
}

function formatDeltaSummary(current: number, previous: number, compareLabel: string) {
  const diff = current - previous;
  const sign = diff > 0 ? '+' : '';
  const prefix = compareLabel ? ` in ${compareLabel}` : '';
  if (previous === 0) {
    return diff === 0
      ? `No change vs 0${prefix}`
      : `${sign}${formatLongNumber(diff)} vs 0${prefix}`;
  }
  const pct = (diff / previous) * 100;
  return `${sign}${pct.toFixed(1)}% (${sign}${formatLongNumber(diff)} vs ${formatLongNumber(previous)}${prefix})`;
}

function formatPercentChange(current: number, previous: number) {
  const diff = current - previous;
  const sign = diff > 0 ? '+' : '';
  if (previous === 0) return diff === 0 ? '0%' : `${sign}${formatLongNumber(diff)}`;
  return `${sign}${((diff / previous) * 100).toFixed(1)}%`;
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

function DailyUsersChart({
  values,
  compareValues,
  currentPeriodLabel,
  comparePeriodLabel,
  annotations = [],
}: {
  values: Array<{ x: string; y: number }>;
  compareValues?: Array<{ x: string; y: number }>;
  currentPeriodLabel?: string;
  comparePeriodLabel?: string;
  annotations?: TimelineAnnotation[];
}) {
  const chartId = useId();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const safeValues = useMemo(
    () =>
      values.map(value => ({ ...value, y: Number.isFinite(value.y) ? Math.max(0, value.y) : 0 })),
    [values],
  );
  const safeCompareValues = useMemo(
    () =>
      compareValues?.map(value => ({
        ...value,
        y: Number.isFinite(value.y) ? Math.max(0, value.y) : 0,
      })),
    [compareValues],
  );
  const hasCompare = Boolean(safeCompareValues?.length);
  const max = Math.max(
    1,
    ...safeValues.map(value => value.y),
    ...(safeCompareValues?.map(value => value.y) ?? []),
  );
  const yTicks = Array.from(new Set([0, 0.25, 0.5, 0.75, 1].map(ratio => Math.round(max * ratio))));
  const annotationsByDate = useMemo(() => {
    const map = new Map<string, TimelineAnnotation[]>();
    for (const item of annotations) {
      const list = map.get(item.dateKey);
      if (list) list.push(item);
      else map.set(item.dateKey, [item]);
    }
    return map;
  }, [annotations]);

  const points = safeValues.map((value, index) => {
    const comparePoint = safeCompareValues?.[index];
    return {
      ...value,
      xPct: safeValues.length <= 1 ? 50 : (index / (safeValues.length - 1)) * 100,
      yPct: (value.y / max) * 100,
      comparePoint,
      compareYPct: comparePoint ? (comparePoint.y / max) * 100 : null,
      dayAnnotations: annotationsByDate.get(value.x) ?? [],
    };
  });
  const matchedAnnotations = points.flatMap(point =>
    point.dayAnnotations.map(item => ({ ...item, xPct: point.xPct })),
  );
  const activeIndex = points.findIndex(point => point.x === selectedDate);
  const activePoint = activeIndex >= 0 ? points[activeIndex] : null;
  const line = points
    .map(({ xPct, yPct }, index) => `${index ? 'L' : 'M'} ${xPct} ${100 - yPct}`)
    .join(' ');
  const compareLine = hasCompare
    ? points
        .filter(
          (point): point is typeof point & { compareYPct: number } => point.compareYPct != null,
        )
        .map(({ xPct, compareYPct }, index) => `${index ? 'L' : 'M'} ${xPct} ${100 - compareYPct}`)
        .join(' ')
    : '';
  const area =
    points.length > 1 ? `${line} L ${points.at(-1)?.xPct} 100 L ${points[0].xPct} 100 Z` : '';
  const labelIndexes = Array.from(
    new Set([0, Math.floor((safeValues.length - 1) / 2), safeValues.length - 1]),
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

  const releaseActivePointer = (clearSelection: boolean) => {
    const pointerId = activePointerIdRef.current;
    if (pointerId !== null) {
      try {
        if (plotRef.current?.hasPointerCapture?.(pointerId)) {
          plotRef.current.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore release errors when pointer capture was already lost.
      }
      activePointerIdRef.current = null;
    }
    if (clearSelection) {
      setSelectedDate(null);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleWindowBlur = () => releaseActivePointer(true);
    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) {
      return;
    }
    activePointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic or unsupported pointer capture environments.
    }
    selectNearestPoint(event);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null) {
      if (activePointerIdRef.current !== event.pointerId) return;
      selectNearestPoint(event);
      return;
    }
    if (event.pointerType === 'mouse' || !event.pointerType) {
      selectNearestPoint(event);
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    releaseActivePointer(false);
  };

  const handlePointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) {
      return;
    }
    releaseActivePointer(true);
  };

  const handleLostPointerCapture = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    activePointerIdRef.current = null;
    setSelectedDate(null);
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

  const formatPointReadout = (point: (typeof points)[number]) => {
    const parts = [`${formatDate(point.x)}: ${formatLongNumber(point.y)} ${identityUnit(point.y)}`];
    if (point.comparePoint) {
      const diff = point.y - point.comparePoint.y;
      const sign = diff > 0 ? '+' : '';
      parts.push(
        `vs ${formatDate(point.comparePoint.x)}: ${formatLongNumber(point.comparePoint.y)} (${sign}${formatLongNumber(diff)})`,
      );
    }
    if (point.dayAnnotations.length) {
      parts.push(point.dayAnnotations.map(item => item.note).join('; '));
    }
    return parts.join(' · ');
  };

  return (
    <div className={styles.chart}>
      {hasCompare && (
        <div className={styles.chartLegend} aria-label="Chart series">
          <span className={styles.legendItem}>
            <span className={styles.legendSwatch} data-series="current" aria-hidden="true" />
            {currentPeriodLabel || 'Selected period'}
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendSwatch} data-series="compare" aria-hidden="true" />
            {comparePeriodLabel || 'Comparison period'}
          </span>
        </div>
      )}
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
          ref={plotRef}
          className={styles.chartPlot}
          role="listbox"
          tabIndex={0}
          aria-label="Daily active app identities"
          aria-activedescendant={activePoint ? `${chartId}-point-${activePoint.x}` : undefined}
          aria-describedby={`${chartId}-help`}
          onFocus={() => {
            if (!activePoint && points.length) setSelectedDate(points[0].x);
          }}
          onBlur={() => releaseActivePointer(true)}
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handleLostPointerCapture}
          onPointerLeave={() => {
            if (activePointerIdRef.current === null) setSelectedDate(null);
          }}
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
            {matchedAnnotations.map(item => (
              <line
                key={item.id}
                className={styles.annotationLine}
                x1={item.xPct}
                x2={item.xPct}
                y1={0}
                y2={100}
              />
            ))}
            {area && <path className={styles.area} d={area} />}
            {compareLine && <path className={styles.compareLine} d={compareLine} />}
            {line && <path className={styles.line} d={line} />}
          </svg>
          {points.map(point => {
            const label = formatPointReadout(point);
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
              {formatPointReadout(activePoint)}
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
      {matchedAnnotations.length > 0 && (
        <ul className={styles.annotationList} aria-label="Timeline markers">
          {matchedAnnotations.map(item => (
            <li key={item.id}>
              <strong>{formatDate(item.dateKey)}</strong> — {item.note}
            </li>
          ))}
        </ul>
      )}
      {(hasCompare || matchedAnnotations.length > 0) && (
        <p className={styles.causalityNote}>
          A change after a release or across periods shows timing, not proof the release caused it.
        </p>
      )}
      <p id={`${chartId}-help`} className={styles.chartHelp}>
        Use Left, Right, Home, or End keys to inspect daily values.
      </p>
      <details className={styles.chartTableDetails}>
        <summary>View daily data table</summary>
        <div className={styles.chartTableWrap}>
          <table className={styles.chartTable}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Active app identities</th>
                {hasCompare && <th scope="col">Comparison ({comparePeriodLabel || 'Prior'})</th>}
                {matchedAnnotations.length > 0 && <th scope="col">Markers</th>}
              </tr>
            </thead>
            <tbody>
              {points.map(point => (
                <tr key={point.x}>
                  <td>{formatDate(point.x)}</td>
                  <td>{formatLongNumber(point.y)}</td>
                  {hasCompare && (
                    <td>
                      {point.comparePoint
                        ? `${formatDate(point.comparePoint.x)}: ${formatLongNumber(point.comparePoint.y)}`
                        : '—'}
                    </td>
                  )}
                  {matchedAnnotations.length > 0 && (
                    <td>
                      {point.dayAnnotations.length
                        ? point.dayAnnotations.map(item => item.note).join('; ')
                        : '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Fact({
  label,
  value,
  detail,
  delta,
}: {
  label: string;
  value: string;
  detail?: string;
  delta?: string;
}) {
  return (
    <div className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      <strong className={styles.factValue}>{value}</strong>
      {delta && <span className={styles.factDelta}>{delta}</span>}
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
  if (!values.length || !Number.isFinite(total) || total <= 0) {
    return <div className={styles.empty}>No app identity data for this period</div>;
  }

  return (
    <div className={styles.breakdown}>
      {values.slice(0, 5).map(item => {
        const safeUsers = Number.isFinite(item.users) ? Math.max(0, item.users) : 0;
        const rawPct = (safeUsers / total) * 100;
        const barPct = Math.max(0, Math.min(100, rawPct));
        return (
          <div className={styles.breakdownRow} key={item.value}>
            <div className={styles.breakdownLabel}>
              <span title={item.value}>{item.value}</span>
              <strong>
                {formatLongNumber(safeUsers)} {identityUnit(safeUsers)} · {rawPct.toFixed(1)}% of
                selected range
              </strong>
            </div>
            <div className={styles.track}>
              <span style={{ width: `${barPct}%` }} />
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
  const { query: navQuery, renderUrl } = useNavigation();
  const { startAt, endAt, startDate, endDate, timezone } = useDateParameters();
  const { dateCompare, hasComparison, isAllTime } = useDateRange({ timezone });
  const testMode =
    navQuery.testMode === 'true' || navQuery.tag === 'test' || navQuery.tag === 'eq.test';
  const compareMode =
    navQuery.compare === 'prev' || navQuery.compare === 'yoy' ? navQuery.compare : null;
  const isComparing = Boolean(compareMode && !isAllTime && hasComparison);

  const query = useAnalyticsQuery<AppOverviewData>(
    'app-reports/overview',
    { websiteId },
    { staleTime: 60_000 },
  );
  const compareQuery = useAnalyticsQuery<AppOverviewData>(
    'app-reports/overview',
    {
      websiteId,
      startDate: dateCompare.startDate,
      endDate: dateCompare.endDate,
    },
    { staleTime: 60_000, enabled: isComparing },
  );
  const annotationsQuery = useWebsiteAnnotationsQuery(
    websiteId,
    { startAt, endAt, pageSize: 100 },
    { enabled: !!websiteId, staleTime: 60_000 },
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
  const compareData = isComparing ? compareQuery.data : undefined;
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
  const timelineAnnotations = useMemo<TimelineAnnotation[]>(() => {
    const rows = (
      annotationsQuery.data as
        | { data?: Array<{ id: string; date: string; note: string }> }
        | undefined
    )?.data;
    if (!rows?.length || !data) return [];
    return rows
      .filter(item => item?.id && item?.date && item?.note)
      .map(item => ({
        id: item.id,
        dateKey: toLocalDateKey(item.date, data.range.timezone),
        note: item.note,
      }))
      .filter(item => Boolean(item.dateKey));
  }, [annotationsQuery.data, data]);

  const currentPeriodLabel = data
    ? formatPeriodRange(data.dailyUsers[0]?.x, data.dailyUsers.at(-1)?.x)
    : '';
  const comparePeriodLabel = compareData
    ? formatPeriodRange(compareData.dailyUsers[0]?.x, compareData.dailyUsers.at(-1)?.x)
    : '';
  const compareKindLabel = compareMode === 'yoy' ? 'Previous year' : 'Previous period';

  const reportHref = (slug: string) =>
    renderUrl(`/websites/${websiteId}/app-reports/${slug}`, {
      page: undefined,
      search: undefined,
    });

  const synthesisItems = useMemo(() => {
    if (!data) return [];
    const items: Array<{ id: string; text: string; linkLabel: string; href: string }> = [];

    if (compareData) {
      items.push({
        id: 'compare',
        text: `App identities moved from ${formatLongNumber(compareData.summary.users)} to ${formatLongNumber(data.summary.users)} (${formatPercentChange(data.summary.users, compareData.summary.users)}) and events moved from ${formatLongNumber(compareData.summary.events)} to ${formatLongNumber(data.summary.events)} (${formatPercentChange(data.summary.events, compareData.summary.events)}) vs ${comparePeriodLabel}.`,
        linkLabel: 'Explore recent events',
        href: reportHref('recent-events'),
      });
    }

    const topVersion = data.dimensions.appVersion[0];
    if (topVersion && data.summary.users > 0) {
      const share = ((topVersion.users / data.summary.users) * 100).toFixed(1);
      items.push({
        id: 'version',
        text: `App version ${topVersion.value} accounts for ${formatLongNumber(topVersion.users)} of ${formatLongNumber(data.summary.users)} ${identityUnit(data.summary.users)} (${share}%) in ${currentPeriodLabel || 'the selected range'}.`,
        linkLabel: 'Inspect Versions',
        href: reportHref('versions'),
      });
    }

    const activeCohort = data.retention.find(
      item => item.eligibleUsers > 0 && item.percentage != null,
    );
    if (activeCohort && activeCohort.percentage != null) {
      items.push({
        id: 'retention',
        text: `Day ${activeCohort.day} retention is ${activeCohort.percentage.toFixed(1)}% (${formatLongNumber(activeCohort.returningUsers)} of ${formatLongNumber(activeCohort.eligibleUsers)} eligible identities returned).`,
        linkLabel: 'Open Retention',
        href: reportHref('retention'),
      });
    }

    if (data.summary.errors != null && data.summary.errors > 0) {
      items.push({
        id: 'errors',
        text: `${formatLongNumber(data.summary.errors)} errors were recorded in this range.`,
        linkLabel: 'Review Errors',
        href: reportHref('errors'),
      });
    }

    if (testMode) {
      items.push({
        id: 'test-mode',
        text: 'Test Mode is active — verify incoming SDK signals before shipping to release.',
        linkLabel: 'Open Recent Events',
        href: reportHref('recent-events'),
      });
    }

    return items;
  }, [data, compareData, comparePeriodLabel, currentPeriodLabel, testMode, websiteId, renderUrl]);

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

      {isComparing && compareQuery.error && !compareQuery.isLoading && data && (
        <div className={styles.settingsNotice} role="status">
          <span>Comparison period unavailable; showing selected period only.</span>
          <Button
            size="sm"
            variant="quiet"
            isDisabled={compareQuery.isFetching}
            onPress={() => compareQuery.refetch()}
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
                      {currentPeriodLabel}
                      {compareData && comparePeriodLabel
                        ? ` vs ${comparePeriodLabel} (${compareKindLabel})`
                        : ''}
                    </Text>
                    <Button
                      size="sm"
                      variant="quiet"
                      aria-label="Refresh overview"
                      isDisabled={query.isFetching || compareQuery.isFetching}
                      onPress={() => {
                        query.refetch();
                        if (isComparing) compareQuery.refetch();
                      }}
                    >
                      <Icon>
                        <RefreshCw />
                      </Icon>
                      Refresh
                    </Button>
                  </div>
                </div>
                <DailyUsersChart
                  values={data.dailyUsers}
                  compareValues={compareData?.dailyUsers}
                  currentPeriodLabel={currentPeriodLabel}
                  comparePeriodLabel={
                    comparePeriodLabel ? `${comparePeriodLabel} (${compareKindLabel})` : undefined
                  }
                  annotations={timelineAnnotations}
                />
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
                  delta={
                    compareData
                      ? formatDeltaSummary(
                          data.summary.users,
                          compareData.summary.users,
                          comparePeriodLabel,
                        )
                      : undefined
                  }
                  detail="Distinct clientUser IDs in selected range"
                />
                <Fact
                  label="Events"
                  value={formatLongNumber(data.summary.events)}
                  delta={
                    compareData
                      ? formatDeltaSummary(
                          data.summary.events,
                          compareData.summary.events,
                          comparePeriodLabel,
                        )
                      : undefined
                  }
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
                          <span
                            style={{
                              width: `${Math.max(0, Math.min(100, Number.isFinite(item.percentage) ? (item.percentage ?? 0) : 0))}%`,
                            }}
                          />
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

              <Panel
                className={styles.synthesisPanel}
                aria-label="What changed and next to investigate"
              >
                <div className={styles.panelHeading}>
                  <div>
                    <div className={styles.panelTitleRow}>
                      <Heading size="base">What changed &amp; next to investigate</Heading>
                      <ScopeTag testMode={testMode} />
                    </div>
                    <Text color="muted" size="sm">
                      Observed signals from this Overview range with direct report links.
                    </Text>
                  </div>
                </div>
                {synthesisItems.length > 0 ? (
                  <ul className={styles.synthesisList}>
                    {synthesisItems.map(item => (
                      <li key={item.id} className={styles.synthesisItem}>
                        <span>{item.text}</span>
                        <Link className={styles.synthesisLink} href={item.href}>
                          {item.linkLabel}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.synthesisEmpty}>
                    No app identities or events were recorded in this range. Inspect Recent Events
                    or check SDK setup if you expected traffic.
                  </p>
                )}
                <nav className={styles.synthesisLinks} aria-label="Next investigation reports">
                  <Link href={reportHref('recent-events')}>Explore</Link>
                  <Link href={reportHref('devices')}>Metrics</Link>
                  <Link href={reportHref('retention')}>Customers</Link>
                  <Link href={reportHref('versions')}>Versions</Link>
                </nav>
              </Panel>
            </>
          )}
        </LoadingPanel>
      )}
    </section>
  );
}
