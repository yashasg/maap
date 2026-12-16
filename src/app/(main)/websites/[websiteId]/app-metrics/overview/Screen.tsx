'use client';

import {
  Badge,
  Banner,
  Box,
  Button,
  ButtonGroup,
  Dropdown,
  EmptyState,
  Menu,
  Modal,
  SeriesIcon,
  Stack,
  Text,
  useTheme2,
} from '@grafana/ui';
import { endOfDay, isValid, parseISO } from 'date-fns';
import { useLocale, useTranslations } from 'next-intl';
import {
  type CSSProperties,
  cloneElement,
  type KeyboardEvent,
  type PointerEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from '@/components/common/Link';
import { MaapGrafanaProvider } from '@/components/grafana/MaapGrafanaProvider';
import { useNavigation } from '@/components/hooks';
import {
  readCachedAppSettings,
  useAppSettingsQuery,
} from '@/components/hooks/queries/useAppSettingsQuery';
import { useWebsiteAnnotationsQuery } from '@/components/hooks/queries/useWebsiteAnnotationsQuery';
import { useWindowEvent } from '@/components/hooks/useWindowEvent';
import { APP_COLOR_PALETTES, DEFAULT_APP_SETTINGS, overviewColors } from '@/lib/app-settings';
import { getDateRangeValue } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';
import { OverviewSkeleton } from '../ReportSkeleton';
import styles from './Overview.module.css';
import type { AppOverviewData, BreakdownValue, useOverview } from './useOverview';

function useDayFormat(includeYear: boolean) {
  const locale = useLocale();
  return useMemo(() => {
    const short = new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const full = includeYear
      ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
      : short;
    return (value: string, axis = false) => {
      const date = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(date.getTime())) return value || '—';
      return (axis ? short : full).format(date);
    };
  }, [locale, includeYear]);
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

function periodDays({ dailyUsers, range }: AppOverviewData) {
  return {
    first: dailyUsers[0]?.x || toLocalDateKey(range.startAt, range.timezone),
    last: dailyUsers.at(-1)?.x || toLocalDateKey(range.endAt, range.timezone),
  };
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

const panel = {
  backgroundColor: 'primary',
  borderColor: 'weak',
  borderStyle: 'solid',
  borderRadius: 'default',
  display: 'flex',
  direction: 'column',
  gap: 2,
  minWidth: 0,
  padding: { xs: 1.5, md: 2.5 },
} as const;

function PanelTitle({ title, testMode }: { title: string; testMode: boolean }) {
  const t = useTranslations('appReportsNav');
  return (
    <Stack alignItems="center" wrap="wrap">
      <Text element="h2" variant="h5" weight="bold">
        {title}
      </Text>
      <Badge
        color={testMode ? 'brand' : 'darkgrey'}
        data-scope={testMode ? 'test' : 'release'}
        text={t(testMode ? 'scope-test' : 'scope-release')}
      />
    </Stack>
  );
}

function RetryNotice({
  message,
  busy,
  onRetry,
}: {
  message: string;
  busy: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations('appReportsNav');
  return (
    <Banner
      compact
      variant="warning"
      role="status"
      action={
        <Button disabled={busy} onClick={onRetry}>
          {t('retry')}
        </Button>
      }
    >
      {message}
    </Banner>
  );
}

function DailyUsersChart({
  testMode,
  timezone,
  themeStyle,
  values,
  compareValues,
  formatDate,
  currentPeriodLabel,
  comparePeriodLabel,
  annotations,
}: {
  testMode: boolean;
  timezone: string;
  themeStyle: CSSProperties;
  values: AppOverviewData['dailyUsers'];
  compareValues?: AppOverviewData['dailyUsers'];
  formatDate: ReturnType<typeof useDayFormat>;
  currentPeriodLabel: string;
  comparePeriodLabel: string;
  annotations: TimelineAnnotation[];
}) {
  const chartId = useId();
  const t = useTranslations('appReportsNav');
  const label = useTranslations('label');
  const { router, updateParams } = useNavigation();
  const locale = useLocale();
  const count = useMemo(() => new Intl.NumberFormat(locale).format, [locale]);
  const [dialog, setDialog] = useState<'view' | 'inspect' | null>(null);
  const [hidden, setHidden] = useState<'current' | 'comparison' | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [anchor, setAnchor] = useState<number | null>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    start: number;
    cancelled: boolean;
  } | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const hasCompare = Boolean(compareValues?.length);
  const showCurrent = !hasCompare || hidden !== 'current';
  const showComparison = hasCompare && hidden !== 'comparison';
  const max = useMemo(() => {
    let peak = 1;
    for (const { y } of values) if (showCurrent && Number.isFinite(y)) peak = Math.max(peak, y);
    if (showComparison) {
      for (const { y } of compareValues) if (Number.isFinite(y)) peak = Math.max(peak, y);
    }
    return peak;
  }, [values, compareValues, showCurrent, showComparison]);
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

  const points = useMemo(() => {
    const day = (key: string) => Date.parse(`${key}T00:00:00Z`);
    const start = day(values[0]?.x);
    const compareStart = day(compareValues?.[0]?.x);
    const prior = new Map(compareValues?.map(point => [day(point.x) - compareStart, point]));
    return values.map((value, index) => {
      const comparePoint = prior.get(day(value.x) - start);
      const y = Number.isFinite(value.y) && value.y >= 0 ? value.y : null;
      const previous =
        Number.isFinite(comparePoint?.y) && comparePoint.y >= 0 ? comparePoint.y : null;
      const dayAnnotations = annotationsByDate.get(value.x) ?? [];
      const date = formatDate(value.x);
      const parts: string[] = [];
      if (showCurrent) parts.push(y === null ? `${date}: —` : t('daily-count', { date, count: y }));
      const compareDate = comparePoint && formatDate(comparePoint.x);
      if (showComparison && showCurrent && y !== null && previous !== null) {
        const diff = y - previous;
        parts.push(
          t('daily-comparison', {
            date: compareDate,
            count: count(previous),
            delta: `${diff > 0 ? '+' : ''}${count(diff)}`,
          }),
        );
      } else if (showComparison) {
        parts.push(
          previous === null
            ? `${compareDate || comparePeriodLabel}: —`
            : t('daily-count', { date: compareDate, count: previous }),
        );
      }
      if (dayAnnotations.length) parts.push(dayAnnotations.map(item => item.note).join('; '));
      return {
        x: value.x,
        y,
        date,
        compareDate,
        label: parts.join(' · '),
        xPct: values.length <= 1 ? 50 : (index / (values.length - 1)) * 100,
        yPct: showCurrent && y !== null ? (y / max) * 100 : null,
        previous,
        compareYPct: showComparison && previous !== null ? (previous / max) * 100 : null,
        dayAnnotations,
      };
    });
  }, [
    values,
    compareValues,
    comparePeriodLabel,
    showCurrent,
    showComparison,
    annotationsByDate,
    formatDate,
    count,
    max,
    t,
  ]);
  const { line, compareLine, area, matchedAnnotations, hasActivity } = useMemo(() => {
    const path = (key: 'yPct' | 'compareYPct') =>
      points
        .map((point, index) => {
          const y = point[key];
          if (y === null) return '';
          return `${points[index - 1]?.[key] == null ? 'M' : 'L'} ${point.xPct} ${100 - y}`;
        })
        .join(' ')
        .trim();
    const line = path('yPct');
    return {
      line,
      compareLine: path('compareYPct'),
      area:
        points.length > 1 && points.every(point => point.yPct !== null)
          ? `${line} L 100 100 L 0 100 Z`
          : '',
      matchedAnnotations: points.flatMap(point =>
        point.dayAnnotations.map(item => ({ ...item, xPct: point.xPct })),
      ),
      hasActivity: points.some(point => (showCurrent ? point.y : point.previous) !== 0),
    };
  }, [points, showCurrent]);
  const activePoint = points[activeIndex];
  const startPoint = anchor === null ? null : points[anchor];
  // Keep unchanged options referentially stable when scrubbing a long range.
  const options = useMemo(
    () =>
      points.map(point => (
        <div
          key={point.x}
          id={`${chartId}-point-${point.x}`}
          role="option"
          aria-selected={false}
          aria-label={point.label}
          className={styles.point}
          style={{ left: `${point.xPct}%`, bottom: `${point.yPct ?? point.compareYPct ?? 0}%` }}
          data-series={
            point.yPct !== null ? 'current' : point.compareYPct !== null ? 'comparison' : 'missing'
          }
        />
      )),
    [points, chartId],
  );
  const plotOptions = options.slice();
  if (activePoint)
    plotOptions[activeIndex] = cloneElement(options[activeIndex], { 'aria-selected': true });
  const labelIndexes = Array.from(
    new Set([0, Math.floor((values.length - 1) / 2), values.length - 1]),
  ).filter(index => index >= 0);

  const zoom = (from: number, to: number) => {
    const first = Math.min(from, to);
    const last = Math.max(from, to);
    if (first === last || (first === 0 && last === points.length - 1)) return;
    // getDateRangeValue stores wall time. useDateParameters applies the profile timezone once.
    const start = parseISO(points[first].x);
    const end = endOfDay(parseISO(points[last].x));
    if (!isValid(start) || !isValid(end) || start > end) return;
    setDialog(null);
    router.push(
      updateParams({
        date: getDateRangeValue(start, end),
        offset: undefined,
        unit: undefined,
        page: undefined,
      }),
    );
  };

  const nearestPoint = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return 0;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    return Math.round(ratio * (points.length - 1));
  };

  const releaseActivePointer = (clearSelection: boolean) => {
    const pointer = drag.current;
    drag.current = null;
    if (pointer && plotRef.current?.hasPointerCapture?.(pointer.id)) {
      plotRef.current.releasePointerCapture(pointer.id);
    }
    setAnchor(null);
    if (clearSelection) setActiveIndex(-1);
  };

  useWindowEvent('blur', () => releaseActivePointer(true));

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) {
      drag.current.cancelled = true;
      setAnchor(null);
      return;
    }
    if (event.button !== 0) return;
    const start = nearestPoint(event);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start,
      cancelled: false,
    };
    setAnchor(null);
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic or unsupported pointer capture environments.
    }
    setActiveIndex(start);
  };

  const isDrag = (event: PointerEvent<HTMLDivElement>) => {
    const pointer = drag.current;
    const distance = Math.abs(event.clientX - pointer.x);
    return (
      !pointer.cancelled &&
      distance >= (event.pointerType === 'touch' ? 20 : 5) &&
      distance > Math.abs(event.clientY - pointer.y)
    );
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) {
      if (drag.current.id !== event.pointerId || drag.current.cancelled) return;
      setAnchor(isDrag(event) ? drag.current.start : null);
      setActiveIndex(nearestPoint(event));
    } else if (anchor === null && (event.pointerType === 'mouse' || !event.pointerType)) {
      setActiveIndex(nearestPoint(event));
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    if (isDrag(event)) zoom(drag.current.start, nearestPoint(event));
    releaseActivePointer(false);
  };

  const handlePointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === event.pointerId) releaseActivePointer(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      releaseActivePointer(true);
      return;
    }
    if (event.key === 'Enter' && startPoint && activePoint) {
      event.preventDefault();
      zoom(anchor, activeIndex);
      setAnchor(null);
      return;
    }
    const current = Math.max(activeIndex, 0);
    const next = {
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      Home: 0,
      End: points.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setAnchor(event.shiftKey ? (anchor ?? current) : null);
    setActiveIndex(Math.max(0, Math.min(points.length - 1, next)));
  };

  const chart = (
    <div className={styles.chart}>
      <div className={styles.chartLegend} role="group" aria-label={t('chart-series')}>
        {hasCompare ? (
          <Button
            className={styles.legendItem}
            fill="text"
            variant="secondary"
            aria-pressed={showCurrent}
            onClick={() => setHidden(showCurrent ? 'current' : null)}
          >
            <SeriesIcon color="var(--overview-accent)" /> {currentPeriodLabel}
          </Button>
        ) : (
          <span className={styles.legendItem}>
            <SeriesIcon color="var(--overview-accent)" /> {currentPeriodLabel}
          </span>
        )}
        {hasCompare && (
          <Button
            className={styles.legendItem}
            fill="text"
            variant="secondary"
            aria-pressed={showComparison}
            onClick={() => setHidden(showComparison ? 'comparison' : null)}
          >
            <SeriesIcon color="var(--overview-comparison)" lineStyle={{ fill: 'dash' }} />{' '}
            {comparePeriodLabel}
          </Button>
        )}
      </div>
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
          aria-label={t('daily-identities')}
          aria-activedescendant={activePoint ? `${chartId}-point-${activePoint.x}` : undefined}
          aria-describedby={`${chartId}-help`}
          onFocus={() => {
            if (!activePoint && !drag.current) setActiveIndex(0);
          }}
          onBlur={() => releaseActivePointer(true)}
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handlePointerCancel}
          onPointerLeave={event => {
            // Touch browsers dispatch pointerleave as soon as a finger lifts.
            if (event.pointerType !== 'touch' && !drag.current && anchor === null) {
              setActiveIndex(-1);
            }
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
            {startPoint && activePoint && (
              <rect
                x={Math.min(startPoint.xPct, activePoint.xPct)}
                width={Math.abs(startPoint.xPct - activePoint.xPct)}
                height={100}
                fill="var(--primary)"
                opacity={0.2}
              />
            )}
          </svg>
          {activePoint && (
            <div
              className={styles.cursor}
              aria-hidden="true"
              style={{ left: `${activePoint.xPct}%` }}
            >
              {showCurrent && activePoint.compareYPct != null && (
                <span style={{ bottom: `${activePoint.compareYPct}%` }} />
              )}
            </div>
          )}
          {plotOptions}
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
                {formatDate(point.x, true)}
              </span>
            );
          })}
        </div>
      </div>
      <div className={styles.readout}>
        <span id={`${chartId}-help`}>
          {hasActivity ? t('inspect-daily') : t('no-daily-activity')}
          {points.length > 2 && ` ${t('zoom-help')}`}
        </span>
        {activePoint && (
          <Text role="status" dir="auto" weight="bold" tabular>
            {activePoint.label}
          </Text>
        )}
      </div>
      {matchedAnnotations.length > 0 && (
        <ul className={styles.annotationList} aria-label={t('timeline-markers')}>
          {matchedAnnotations.map(item => (
            <li key={item.id}>
              <strong>{formatDate(item.dateKey)}</strong> — <bdi>{item.note}</bdi>
            </li>
          ))}
        </ul>
      )}
      {(hasCompare || matchedAnnotations.length > 0) && (
        <p className={styles.causalityNote}>
          A change after a release or across periods shows timing, not proof the release caused it.
        </p>
      )}
      <Button variant="secondary" fill="text" icon="table" onClick={() => setDialog('inspect')}>
        {t('daily-table')}
      </Button>
    </div>
  );

  return (
    <Box {...panel} minHeight={points.length ? 'var(--daily-height)' : undefined}>
      <div className={styles.chartHeading}>
        <PanelTitle title={t('daily-title')} testMode={testMode} />
        {points.length > 0 && (
          <Dropdown
            placement="bottom-end"
            overlay={
              <Menu ariaLabel={t('panel-actions')}>
                <Menu.Item label={label('view')} icon="eye" onClick={() => setDialog('view')} />
                <Menu.Item
                  label={t('inspect-data')}
                  icon="table"
                  onClick={() => setDialog('inspect')}
                />
              </Menu>
            }
          >
            <Button variant="secondary" icon="ellipsis-v" aria-label={t('panel-actions')} />
          </Dropdown>
        )}
        <Text color="secondary" variant="body">
          {t('daily-description', { timezone })}
        </Text>
      </div>
      {!points.length ? (
        <EmptyState variant="not-found" hideImage message={t('no-daily-data')} />
      ) : (
        dialog !== 'view' && chart
      )}
      {dialog && points.length > 0 && (
        <Modal
          isOpen
          className={styles.panelDialog}
          title={dialog === 'view' ? t('daily-title') : t('inspect-data')}
          onDismiss={() => setDialog(null)}
        >
          <div className={styles.screen} style={themeStyle}>
            <Text color="secondary">
              {t(testMode ? 'scope-test' : 'scope-release')} · {timezone} · {currentPeriodLabel}
            </Text>
            {dialog === 'view' ? (
              chart
            ) : (
              <div
                className={styles.chartTableWrap}
                role="region"
                aria-label={t('daily-table')}
                tabIndex={0}
              >
                <table className={styles.chartTable} aria-label={t('daily-identities')}>
                  <thead>
                    <tr>
                      <th scope="col">{label('date')}</th>
                      <th scope="col">{t('daily-identities')}</th>
                      {hasCompare && (
                        <th scope="col">{t('comparison', { period: comparePeriodLabel })}</th>
                      )}
                      {matchedAnnotations.length > 0 && (
                        <th className={styles.markers} scope="col">
                          {t('markers')}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {points.map(point => (
                      <tr key={point.x}>
                        <td>{point.date}</td>
                        <td>{point.y === null ? '—' : count(point.y)}</td>
                        {hasCompare && (
                          <td>
                            {point.compareDate
                              ? `${point.compareDate}: ${point.previous === null ? '—' : count(point.previous)}`
                              : '—'}
                          </td>
                        )}
                        {matchedAnnotations.length > 0 && (
                          <td className={styles.markers} dir="auto">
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
            )}
          </div>
        </Modal>
      )}
    </Box>
  );
}

function Fact({
  label,
  value,
  detail,
  delta,
  text = false,
}: {
  label: string;
  value: string;
  detail?: string;
  delta?: string;
  text?: boolean;
}) {
  return (
    <div className={styles.fact}>
      <Text variant="body" weight="medium">
        {label}
      </Text>
      <Text variant={text ? 'h4' : 'h1'} weight="bold" tabular={!text}>
        {value}
      </Text>
      {delta && (
        <Text variant="bodySmall" weight="bold" tabular dir="auto">
          {delta}
        </Text>
      )}
      {detail && (
        <Text variant="bodySmall" color="secondary">
          {detail}
        </Text>
      )}
    </div>
  );
}

function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <ButtonGroup className={styles.segmented} role="group" aria-label={label}>
      {options.map(option => (
        <Button
          key={option.value}
          type="button"
          variant="primary"
          fill={value === option.value ? 'solid' : 'outline'}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </ButtonGroup>
  );
}

function Breakdown({ values, total }: { values: BreakdownValue[]; total: number }) {
  if (!values.length || !Number.isFinite(total) || total <= 0) {
    return (
      <EmptyState variant="not-found" hideImage message="No app identity data for this period" />
    );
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
              <span dir="auto">{item.value}</span>
              <strong dir="auto">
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

interface OverviewProps {
  websiteId: string;
  report: ReturnType<typeof useOverview>;
}

export default function Screen(props: OverviewProps) {
  return (
    <MaapGrafanaProvider>
      <Overview {...props} />
    </MaapGrafanaProvider>
  );
}

function Overview({ websiteId, report }: OverviewProps) {
  const theme = useTheme2();
  const t = useTranslations();
  const { query: navQuery, renderUrl } = useNavigation();
  const { startAt, endAt, startDate, endDate, timezone } = report.dates;
  const { query, compareQuery, compareMode, isComparing, refresh, refreshing } = report;
  const testMode =
    navQuery.testMode === 'true' || navQuery.tag === 'test' || navQuery.tag === 'eq.test';
  const annotationsQuery = useWebsiteAnnotationsQuery(
    websiteId,
    { startAt, endAt, pageSize: 100 },
    { enabled: !!websiteId, staleTime: 60_000, placeholderData: undefined },
  );
  const settingsQuery = useAppSettingsQuery(websiteId, { staleTime: 60_000 });
  const [appMode, setAppMode] = useState<'versions' | 'builds'>('versions');
  const [systemMode, setSystemMode] = useState<'major' | 'minor'>('major');

  const cachedSettings = useMemo(() => readCachedAppSettings(websiteId), [websiteId]);

  const data = query.data;
  // A failed refetch retains cached data. Don't compare two different refreshes.
  const compareData =
    isComparing && !query.error && !compareQuery.error ? compareQuery.data : undefined;
  // ponytail: reuse last persisted display settings while loading to prevent layout/accent shift
  const settings = settingsQuery.data
    ? settingsQuery.data
    : settingsQuery.error
      ? DEFAULT_APP_SETTINGS
      : (cachedSettings ?? DEFAULT_APP_SETTINGS);
  const colors = overviewColors(theme.isDark);
  const accent = APP_COLOR_PALETTES[settings.colorScheme][0];
  const customSeries = theme.isDark
    ? settings.colorScheme === 'emo'
      ? '#d4d4dc'
      : accent
    : `color-mix(in srgb, ${accent} 78%, ${theme.colors.text.primary})`;
  const defaultPalette = settings.colorScheme === 'default';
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
    if (!rows?.length || !data || annotationsQuery.error) return [];
    return rows
      .filter(item => item?.id && item?.date && item?.note)
      .map(item => ({
        id: item.id,
        dateKey: toLocalDateKey(item.date, data.range.timezone),
        note: item.note,
      }))
      .filter(item => Boolean(item.dateKey));
  }, [annotationsQuery.data, annotationsQuery.error, data]);

  const current = data
    ? periodDays(data)
    : { first: toLocalDateKey(startDate, timezone), last: toLocalDateKey(endDate, timezone) };
  const comparison = compareData && periodDays(compareData);
  const formatDate = useDayFormat(
    compareMode === 'yoy' ||
      (comparison?.first || current.first).slice(0, 4) !== current.last.slice(0, 4),
  );
  const periodLabel = ({ first, last }: ReturnType<typeof periodDays>) => {
    if (!first || !last) return '';
    return first === last ? formatDate(first) : `${formatDate(first)} – ${formatDate(last)}`;
  };
  const currentPeriodLabel = periodLabel(current);
  const compareKindLabel = t(
    compareMode === 'yoy' ? 'label.previous-year' : 'label.previous-period',
  );
  const compareRange = comparison && periodLabel(comparison);
  const comparePeriodLabel = compareRange || compareKindLabel;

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

  const themeStyle = {
    '--overview-accent': defaultPalette ? colors.primary : customSeries,
    '--overview-comparison': defaultPalette ? colors.comparison : colors.muted,
    '--surface': theme.colors.background.primary,
    '--secondary': theme.colors.background.secondary,
    '--muted': theme.colors.text.secondary,
    '--border': theme.colors.border.weak,
    '--primary': theme.colors.primary.main,
    '--radius': theme.shape.radius.default,
    color: theme.colors.text.primary,
    gap: theme.spacing(2),
  } as CSSProperties;
  return (
    <section
      className={`${styles.screen} ${
        settings.overviewLayout === 'website' ? styles.websiteLayout : ''
      }`}
      style={themeStyle}
      data-overview-layout={settings.overviewLayout}
      data-comparing={isComparing}
      data-color-scheme={settings.colorScheme}
      data-scope={testMode ? 'test' : 'release'}
      aria-label="Overview"
    >
      {settingsQuery.error && !settingsQuery.isLoading && (
        <RetryNotice
          message={t(
            settingsQuery.data
              ? 'appReportsNav.settings-stale'
              : 'appReportsNav.settings-unavailable',
          )}
          busy={settingsQuery.isFetching}
          onRetry={() => settingsQuery.refetch()}
        />
      )}

      {data && query.error && (
        <RetryNotice
          message={t('appReportsNav.overview-stale')}
          busy={refreshing}
          onRetry={refresh}
        />
      )}
      {data && annotationsQuery.error && (
        <RetryNotice
          message={t('appReportsNav.markers-unavailable')}
          busy={annotationsQuery.isFetching}
          onRetry={() => annotationsQuery.refetch()}
        />
      )}
      {isComparing && compareQuery.error && !query.error && data && (
        <RetryNotice
          message={t('appReportsNav.comparison-unavailable')}
          busy={compareQuery.isFetching}
          onRetry={() => compareQuery.refetch()}
        />
      )}

      {query.error && !query.isLoading && !data ? (
        <Banner
          variant="error"
          action={
            <Button disabled={query.isFetching} onClick={() => query.refetch()}>
              {t('appReportsNav.retry')}
            </Button>
          }
        >
          <Text element="h2" variant="h5" weight="bold">
            Couldn’t load Overview
          </Text>
          <Text element="p" weight="medium">
            Selected scope: {currentPeriodLabel} · {timezone} ·{' '}
            {t(testMode ? 'appReportsNav.scope-test' : 'appReportsNav.scope-release')}
          </Text>
          <Text element="p">
            The analytics service may be temporarily unavailable, your session may have expired, or
            the selected date range timed out.
          </Text>
        </Banner>
      ) : (
        <Stack
          direction="column"
          gap={2}
          minWidth={0}
          minHeight="32rem"
          aria-busy={refreshing || query.isLoading}
        >
          {!data ? (
            <OverviewSkeleton comparing={isComparing} />
          ) : (
            <>
              <div className={styles.metricStrip}>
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
                  label="App identities in the last hour"
                  value={formatLongNumber(data.summary.usersLastHour)}
                  detail="Rolling 60 minutes · distinct clientUser IDs"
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
                <Fact
                  label={t('appReportsNav.errors')}
                  text={data.summary.errors == null}
                  value={
                    data.summary.errors == null
                      ? t('appReportsNav.not-available')
                      : formatLongNumber(data.summary.errors)
                  }
                />
                <Fact
                  label={t('appReportsNav.most-used-sdk')}
                  text
                  value={data.summary.mostUsedSdk ?? t('appReportsNav.unknown')}
                />
              </div>

              <DailyUsersChart
                key={`${websiteId}:${testMode}:${startAt}:${endAt}:${timezone}:${compareMode}`}
                themeStyle={themeStyle}
                testMode={testMode}
                timezone={data.range.timezone}
                values={data.dailyUsers}
                compareValues={compareData?.dailyUsers}
                formatDate={formatDate}
                currentPeriodLabel={currentPeriodLabel}
                comparePeriodLabel={
                  compareRange ? `${compareRange} (${compareKindLabel})` : compareKindLabel
                }
                annotations={timelineAnnotations}
              />

              <div className={styles.detailGrid}>
                <Box {...panel}>
                  <div>
                    <PanelTitle title="App Identity Retention" testMode={testMode} />
                    <Text color="secondary" variant="body">
                      New app identities returning on the exact day; cohorts are eligible only when
                      first-seen day + N falls inside the selected range.
                    </Text>
                  </div>
                  <div className={styles.retention}>
                    {data.retention.map(item => (
                      <div className={styles.retentionRow} key={item.day}>
                        <div className={styles.retentionLabel}>
                          <span>Day {item.day}</span>
                          <strong dir="auto">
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
                    <Text color="secondary" variant="body">
                      The selected range has no app identity cohort old enough to measure.
                    </Text>
                  )}
                </Box>

                <Box {...panel}>
                  <div className={styles.panelHeading}>
                    <PanelTitle title="App Versions" testMode={testMode} />
                    <SegmentedControl
                      label={t('appReportsNav.app-version-grouping')}
                      value={appMode}
                      options={[
                        { value: 'versions', label: t('appReportsNav.versions') },
                        { value: 'builds', label: t('appReportsNav.builds') },
                      ]}
                      onChange={setAppMode}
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
                </Box>

                <Box {...panel}>
                  <div className={styles.panelHeading}>
                    <PanelTitle title="System Versions" testMode={testMode} />
                    <SegmentedControl
                      label={t('appReportsNav.system-version-grouping')}
                      value={systemMode}
                      options={[
                        { value: 'major', label: t('appReportsNav.major') },
                        { value: 'minor', label: t('appReportsNav.minor') },
                      ]}
                      onChange={setSystemMode}
                    />
                  </div>
                  <Breakdown total={data.summary.users} values={systemVersions} />
                </Box>
              </div>

              <Box {...panel} element="section" aria-label="What changed and next to investigate">
                <div>
                  <PanelTitle title="What changed &amp; next to investigate" testMode={testMode} />
                  <Text color="secondary" variant="body">
                    Observed signals from this Overview range with direct report links.
                  </Text>
                </div>
                {synthesisItems.length > 0 ? (
                  <ul className={styles.synthesisList}>
                    {synthesisItems.map(item => (
                      <li key={item.id} className={styles.synthesisItem}>
                        <span dir="auto">{item.text}</span>
                        <Link className={styles.synthesisLink} href={item.href}>
                          {item.linkLabel}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.synthesisEmpty}>
                    {data.summary.users || data.summary.events
                      ? t('appReportsNav.no-overview-insights')
                      : t('appReportsNav.no-overview-activity')}
                  </p>
                )}
                <nav className={styles.synthesisLinks} aria-label="Next investigation reports">
                  <Link href={reportHref('recent-events')}>Explore</Link>
                  <Link href={reportHref('devices')}>Metrics</Link>
                  <Link href={reportHref('retention')}>Customers</Link>
                  <Link href={reportHref('versions')}>Versions</Link>
                </nav>
              </Box>
            </>
          )}
        </Stack>
      )}
    </section>
  );
}
