import { useTheme2 } from '@grafana/ui';
import { colord } from 'colord';
import { useCallback, useEffect, useMemo, useState } from 'react';
import styles from '@/app/(main)/boards/widgets/BoardTelemetryWidgets.module.css';
import { formatFilterSummary } from '@/app/(main)/boards/widgets/eventFilters';
import { eventTabs } from '@/app/(main)/websites/[websiteId]/events/eventTabs';
import type { BarChartProps } from '@/components/charts/BarChart';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import {
  useBarDrillDown,
  useDateRange,
  useLocale,
  useTimezone,
  useWebsiteEventsSeriesQuery,
} from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { getSeriesColors, hex6 } from '@/lib/colors';
import { generateTimeSeries } from '@/lib/date';
import type { EventFilterSpec } from '@/lib/types';

const BarChart = eventTabs.chart;

export interface EventsChartProps extends BarChartProps {
  websiteId: string;
  focusLabel?: string;
  limit?: number;
  allowBarDrill?: boolean;
  eventNames?: string[] | string;
  filters?: EventFilterSpec[];
  groupByProperty?: string;
}

export function EventsChart({
  websiteId,
  focusLabel,
  limit,
  allowBarDrill,
  eventNames,
  filters,
  groupByProperty,
}: EventsChartProps) {
  const theme = useTheme2();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone: timezone });
  const handleBarClick = useBarDrillDown(unit, allowBarDrill);
  const { locale, dateLocale } = useLocale();
  const normalizedEventNames = useMemo(
    () =>
      (Array.isArray(eventNames)
        ? eventNames
        : typeof eventNames === 'string'
          ? eventNames.split(',')
          : []
      )
        .filter((name): name is string => typeof name === 'string')
        .map(name => name.trim())
        .filter(Boolean),
    [eventNames],
  );
  const { data, isLoading, error } = useWebsiteEventsSeriesQuery(websiteId, {
    limit,
    eventNames: normalizedEventNames,
    filters,
    groupByProperty,
  });
  const [label, setLabel] = useState<string>(focusLabel);
  const [hiddenLabels, setHiddenLabels] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (isLoading)
      BarChart.preload().catch(error => console.error('Unable to load Events chart', error));
  }, [isLoading]);

  const handleLegendClick = useCallback((legendLabel: string, willBeHidden: boolean) => {
    setHiddenLabels(prev => {
      const next = new Set(prev);
      if (willBeHidden) next.add(legendLabel);
      else next.delete(legendLabel);
      return next;
    });
  }, []);

  const chartData: any = useMemo(() => {
    if (!data) return;

    const map = (data as any[]).reduce((obj, { x, t, y }) => {
      if (!obj[x]) {
        obj[x] = [];
      }

      obj[x].push({ x: t, y });

      return obj;
    }, {});

    if (!map || Object.keys(map).length === 0) {
      return {
        datasets: [
          {
            data: generateTimeSeries([], startDate, endDate, unit, dateLocale),
            lineTension: 0,
            borderWidth: 1,
          },
        ],
      };
    } else {
      const series = getSeriesColors(theme);
      const colorByKey: Record<string, string> = {};
      const used = new Set<string>();
      const hashOf = Object.fromEntries(
        Object.keys(map).map(key => [key, parseInt(hex6(key), 16)]),
      );
      const orderedKeys = [...Object.keys(map)].sort((a, b) => hashOf[a] - hashOf[b]);
      for (const key of orderedKeys) {
        const start = (hashOf[key] >>> 4) % series.length;
        let chosen = series[start];
        for (let i = 0; i < series.length; i++) {
          const candidate = series[(start + i) % series.length];
          if (!used.has(candidate)) {
            chosen = candidate;
            break;
          }
        }
        used.add(chosen);
        colorByKey[key] = chosen;
      }

      return {
        datasets: Object.keys(map).map(key => {
          const color = colord(colorByKey[key]);
          return {
            label: key,
            data: generateTimeSeries(map[key], startDate, endDate, unit, dateLocale),
            lineTension: 0,
            backgroundColor: color.alpha(0.6).toRgbString(),
            borderColor: color.alpha(0.7).toRgbString(),
            borderWidth: 1,
          };
        }),
        focusLabel,
      };
    }
  }, [data, startDate, endDate, unit, dateLocale, focusLabel, theme]);

  useEffect(() => {
    if (label !== focusLabel) {
      setLabel(focusLabel);
    }
  }, [focusLabel]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);
  const filterSummary = formatFilterSummary(filters);
  const scope = [
    normalizedEventNames.length ? normalizedEventNames.join(', ') : '',
    filterSummary,
    groupByProperty ? `grouped by ${groupByProperty}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const isEmpty = Array.isArray(data) && data.length === 0;

  return (
    // Reserve the 400px plot, 24px gap and first legend row before Chart.js mounts.
    <LoadingPanel isLoading={isLoading} error={error} minHeight="448px">
      <div className={styles.widget}>
        {scope && (
          <div className={styles.scope}>
            <span>{scope}</span>
          </div>
        )}
        {isEmpty ? (
          <EmptyPlaceholder
            minHeight="360px"
            title="No matching events"
            description="No event series matched the selected names and property filters."
          />
        ) : (
          chartData && (
            <BarChart
              chartData={chartData}
              minDate={startDate}
              maxDate={endDate}
              unit={unit}
              stacked={true}
              renderXLabel={renderXLabel}
              height="400px"
              hiddenLabels={hiddenLabels}
              onLegendClick={handleLegendClick}
              onBarClick={handleBarClick}
            />
          )
        )}
      </div>
    </LoadingPanel>
  );
}
