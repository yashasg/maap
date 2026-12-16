import { createTheme, ThemeContext } from '@grafana/data';
import { beforeEach, expect, test, vi } from 'vitest';
import { EventsChart } from '@/components/metrics/EventsChart';
import { render, screen } from '@/test/render';
import { AppReportPanel } from './AppReportPanel';
import { EventPropertyBreakdown } from './EventPropertyBreakdown';
import { EventStatCard } from './EventStatCard';
import {
  bucketBreakdownRows,
  clampWidgetLimit,
  describeQueryError,
  formatFilterSummary,
  sanitizeEventFilters,
  toUniversalEventPropertyParams,
} from './eventFilters';
import { NumericPropertyStats } from './NumericPropertyStats';

const mocks = vi.hoisted(() => ({
  loadBar: vi.fn(),
  loadPie: vi.fn(),
  retry: vi.fn(),
  breakdown: [] as Array<{ value: string | null; total: number }>,
  breakdownError: null as Error | null,
  eventCounts: {
    numerator: { events: 120, comparison: { events: 80 } },
    denominator: { events: 50, comparison: { events: 40 } },
  },
  numeric: {
    total: 45,
    average: 9,
    median: 8,
    p95: 14,
    max: 20,
    min: 0,
    count: 5,
  },
  appMode: 'data' as 'data' | 'empty' | 'error',
  seriesCalls: [] as any[],
}));

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();
  return {
    ...actual,
    useTimezone: () => ({ timezone: 'UTC' }),
    useDateRange: () => ({
      dateRange: {
        startDate: new Date('2026-11-01T00:00:00Z'),
        endDate: new Date('2026-11-03T00:00:00Z'),
        unit: 'day',
      },
    }),
    useLocale: () => ({ locale: 'en-US', dateLocale: undefined }),
    useBarDrillDown: () => vi.fn(),
    useWebsiteEventsSeriesQuery: (...args: any[]) => {
      mocks.seriesCalls.push(args);
      return {
        data: [{ x: 'signup', t: '2026-11-01T00:00:00Z', y: 3 }],
        error: null,
        isLoading: false,
      };
    },
  };
});

vi.mock('@/components/hooks/useApi', () => ({
  useApi: () => ({
    get: vi.fn(),
    useQuery: (options: any) => {
      if (options.queryKey[0] === 'board:event-property-breakdown') {
        return {
          data: mocks.breakdown,
          error: mocks.breakdownError,
          isLoading: false,
        };
      }

      if (options.queryKey[0] === 'board:event-stat') {
        const data =
          mocks.eventCounts[
            options.queryKey[1].event === 'eq.started' ? 'denominator' : 'numerator'
          ];
        return { data, error: null, isLoading: false };
      }

      return { data: undefined, error: null, isLoading: false };
    },
  }),
}));

vi.mock('@/components/hooks/useDateParameters', () => ({
  useDateParameters: () => ({
    startAt: 100,
    endAt: 200,
    timezone: 'UTC',
    unit: 'day',
  }),
}));

vi.mock('@/components/hooks/useFilterParameters', () => ({
  useFilterParameters: () => ({ country: 'US' }),
}));

vi.mock('@/components/hooks/queries/usePropertyNumericStatsQuery', () => ({
  usePropertyNumericStatsQuery: () => ({
    data: mocks.numeric,
    error: null,
    isLoading: false,
  }),
}));

vi.mock('@/components/hooks/queries/useAnalyticsQuery', () => ({
  useAnalyticsQuery: (_path: string, params: { dimension?: string }) => {
    if (mocks.appMode === 'error') {
      return {
        data: undefined,
        error: new Error('failed'),
        isLoading: false,
        refetch: mocks.retry,
      };
    }

    return {
      data: {
        dimension: params.dimension,
        totalEvents: mocks.appMode === 'empty' ? 0 : 10,
        reportedEvents: mocks.appMode === 'empty' ? 0 : 9,
        values:
          mocks.appMode === 'empty'
            ? []
            : [
                { value: params.dimension === 'buildNumber' ? '204' : '2.4.0', events: 7 },
                { value: null, events: 3 },
              ],
      },
      error: null,
      isLoading: false,
    };
  },
}));

vi.mock('@/components/metrics/ListTable', () => ({
  ListTable: ({ data, renderLabel }: any) => (
    <div data-test="list-table">
      {data.map((row: any, index: number) => (
        <div key={row.label}>
          {renderLabel ? renderLabel(row, index) : row.label} {row.count} {row.percent.toFixed(1)}%
        </div>
      ))}
    </div>
  ),
}));

vi.mock('@/components/charts/DistributionBarChart', () => {
  mocks.loadBar();
  return { DistributionBarChart: () => <div data-test="bar-chart" /> };
});

vi.mock('@/components/charts/PieChart', () => {
  mocks.loadPie();
  return {
    PieChart: ({ chartData }) => (
      <div data-test="pie-chart" data-colors={chartData.datasets[0].backgroundColor.join(',')} />
    ),
  };
});

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: () => <div data-test="events-chart" />,
}));

beforeEach(() => {
  mocks.breakdown = [
    { value: 'failed', total: 50 },
    { value: 'success', total: 30 },
    { value: 'queued', total: 15 },
    { value: 'unknown', total: 5 },
  ];
  mocks.breakdownError = null;
  mocks.eventCounts.numerator = { events: 120, comparison: { events: 80 } };
  mocks.eventCounts.denominator = { events: 50, comparison: { events: 40 } };
  mocks.numeric = {
    total: 45,
    average: 9,
    median: 8,
    p95: 14,
    max: 20,
    min: 0,
    count: 5,
  };
  mocks.appMode = 'data';
  mocks.seriesCalls = [];
});

test('buckets breakdown rows and serializes readable event filters', () => {
  expect(bucketBreakdownRows(mocks.breakdown, 2)).toEqual([
    { label: 'failed', count: 50, percent: 50 },
    { label: 'success', count: 30, percent: 30 },
    { label: 'Other', count: 20, percent: 20, isOther: true, hiddenCount: 2 },
  ]);

  const filters = [
    { property: 'duration', operator: 'eq' as const, value: '42', dataType: 2 },
    { property: 'mode', operator: 'neq' as const, value: ' preview ', dataType: 2 },
    { property: 'enabled', operator: 'eq' as const, value: 'true', dataType: 3 },
    { property: '', operator: 'eq' as const, value: 'ignored' },
  ];

  expect(toUniversalEventPropertyParams(filters)).toEqual({
    epf0: '2.eq.duration.42',
    epf1: '1.neq.mode.preview',
    epf2: '3.eq.enabled.true',
  });
  const scope = { epf0: '1.eq.mode.preview', epf2: '1.eq.app%2Eplatform.iOS', event: 'c.pay' };
  expect(toUniversalEventPropertyParams(filters, scope, 'payment')).toEqual({
    ...scope,
    event1: 'eq.payment',
    epf1: '2.eq.duration.42',
    epf3: '1.neq.mode.preview',
    epf4: '3.eq.enabled.true',
  });
  expect(formatFilterSummary(filters)).toBe('duration = 42 · mode != preview · enabled = true');
});

test('renders breakdown data immediately and loads only the selected chart mode', async () => {
  const { rerender } = render(
    <EventPropertyBreakdown
      websiteId="website-1"
      eventName="checkout"
      propertyName="outcome"
      limit={2}
    />,
  );

  expect(screen.getByTestId('list-table')).toHaveTextContent('Other (2 more) 20 20.0%');
  expect(screen.getByText('100 events')).toBeInTheDocument();
  expect(mocks.loadBar).not.toHaveBeenCalled();
  expect(mocks.loadPie).not.toHaveBeenCalled();

  rerender(
    <EventPropertyBreakdown
      websiteId="website-1"
      eventName="checkout"
      propertyName="outcome"
      display="bar"
      limit={2}
    />,
  );
  expect(screen.getByTestId('list-table')).toBeInTheDocument();
  expect(await screen.findByTestId('bar-chart')).toBeInTheDocument();
  expect(mocks.loadPie).not.toHaveBeenCalled();

  rerender(
    <EventPropertyBreakdown
      websiteId="website-1"
      eventName="checkout"
      propertyName="outcome"
      display="donut"
      limit={2}
    />,
  );
  expect(screen.getByText('Other (2 more)')).toBeInTheDocument();
  expect(await screen.findByTestId('pie-chart')).toBeInTheDocument();

  rerender(<EventPropertyBreakdown websiteId="website-1" />);
  expect(screen.getByText('Configure breakdown')).toBeInTheDocument();
});

test('the donut and its legend follow the active Grafana palette together', async () => {
  const widget = (
    <EventPropertyBreakdown
      websiteId="website-1"
      eventName="checkout"
      propertyName="outcome"
      display="donut"
      limit={2}
    />
  );
  const { rerender } = render(widget);
  for (const mode of ['light', 'dark'] as const) {
    const theme = createTheme({ colors: { mode } });
    rerender(<ThemeContext.Provider value={theme}>{widget}</ThemeContext.Provider>);
    const { palette, getColorByName } = theme.visualization;
    const colors = palette.slice(0, 3).map(getColorByName);
    expect(await screen.findByTestId('pie-chart')).toHaveAttribute('data-colors', colors.join(','));
    const legend = screen.getByRole('list', { name: 'outcome breakdown' });
    const swatches = legend.querySelectorAll('[aria-hidden="true"]');
    expect(swatches).toHaveLength(colors.length);
    for (const [index, color] of colors.entries()) {
      expect(swatches[index]).toHaveStyle({ backgroundColor: color });
    }
  }
});

test('renders event count, ratios above 100%, and unavailable zero-denominator ratios', () => {
  const { rerender } = render(
    <EventStatCard websiteId="website-1" eventName="checkout" mode="count" />,
  );

  expect(screen.getByText('120')).toBeInTheDocument();
  expect(screen.getByText('event occurrences')).toBeInTheDocument();
  expect(screen.getByText('+40')).toBeInTheDocument();

  rerender(
    <EventStatCard
      websiteId="website-1"
      mode="ratio"
      eventName="completed"
      denominatorEventName="started"
      numeratorLabel="Completed"
      denominatorLabel="Started"
    />,
  );
  expect(screen.getByText('240.0%')).toBeInTheDocument();
  expect(screen.getByText('120 / 50 events')).toBeInTheDocument();

  mocks.eventCounts.denominator = { events: 0, comparison: { events: 0 } };
  rerender(
    <EventStatCard
      websiteId="website-1"
      mode="ratio"
      eventName="completed"
      denominatorEventName="started"
    />,
  );
  expect(screen.getByText('Not available')).toBeInTheDocument();
  expect(screen.getByText('Denominator has 0 events')).toBeInTheDocument();
  expect(screen.getByText('120 / 0 events')).toBeInTheDocument();
  expect(screen.queryByText('0%')).not.toBeInTheDocument();
});

test('renders numeric stats with measured zeros and separates missing samples', () => {
  mocks.numeric.average = 0;
  mocks.numeric.median = 0;
  const { rerender } = render(
    <NumericPropertyStats
      websiteId="website-1"
      eventName="render"
      propertyName="duration"
      unit="ms"
    />,
  );

  expect(screen.getByText('Average')).toBeInTheDocument();
  expect(screen.getByText('p50 (Median)')).toBeInTheDocument();
  expect(screen.getByText('p95')).toBeInTheDocument();
  expect(screen.getAllByText('0 ms').length).toBeGreaterThan(0);
  expect(screen.getByText('5 numeric samples')).toBeInTheDocument();

  mocks.numeric.count = 0;
  rerender(
    <NumericPropertyStats
      websiteId="website-1"
      eventName="render"
      propertyName="duration"
      unit="ms"
    />,
  );
  expect(screen.getByText('No numeric samples recorded for duration')).toBeInTheDocument();
  expect(screen.queryByText('Average')).not.toBeInTheDocument();
});

test('renders app version and build reports and retries a failed report', async () => {
  const { rerender, user } = render(
    <AppReportPanel websiteId="website-1" report="versions" dimension="appVersion" />,
  );
  expect(screen.getByText('App Versions')).toBeInTheDocument();
  expect(screen.getByText('2.4.0')).toBeInTheDocument();
  expect(screen.getByText('9 of 10 events reported a value')).toBeInTheDocument();

  rerender(<AppReportPanel websiteId="website-1" report="versions" dimension="buildNumber" />);
  expect(screen.getByText('Build Numbers')).toBeInTheDocument();
  expect(screen.getByText('204')).toBeInTheDocument();

  mocks.appMode = 'empty';
  rerender(<AppReportPanel websiteId="website-1" report="versions" />);
  expect(screen.getByText('No version data')).toBeInTheDocument();

  mocks.appMode = 'error';
  rerender(<AppReportPanel websiteId="website-1" report="versions" />);
  expect(screen.getByText('Could not load versions report')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(mocks.retry).toHaveBeenCalledTimes(1);
});

test('passes event names, property filters, and grouping to the events series query', async () => {
  render(
    <EventsChart
      websiteId="website-1"
      eventNames="signup, purchase"
      filters={[{ property: 'plan', operator: 'eq', value: 'pro' }]}
      groupByProperty="platform"
      limit={5}
    />,
  );

  expect(mocks.seriesCalls[0]).toEqual([
    'website-1',
    {
      limit: 5,
      eventNames: ['signup', 'purchase'],
      filters: [{ property: 'plan', operator: 'eq', value: 'pro' }],
      groupByProperty: 'platform',
    },
  ]);
  expect(
    screen.getByText('signup, purchase · plan = pro · grouped by platform'),
  ).toBeInTheDocument();
  expect(await screen.findByTestId('events-chart')).toBeInTheDocument();
});

test('hardens against malformed filters, extreme limits, non-finite stats, and error status codes', () => {
  expect(sanitizeEventFilters(null)).toEqual([]);
  expect(
    sanitizeEventFilters([
      { property: 'ok', operator: 'eq', value: 'yes' },
      { property: 'bad-op', operator: 'bogus' as any, value: '1' },
      null as any,
    ]),
  ).toEqual([{ property: 'ok', operator: 'eq', value: 'yes' }]);

  expect(clampWidgetLimit(-5)).toBe(10);
  expect(clampWidgetLimit(Number.NaN)).toBe(10);
  expect(clampWidgetLimit(999_999)).toBe(100);

  expect(describeQueryError({ status: 403 }, 'Event breakdown')).toMatchObject({
    title: 'Event breakdown unavailable',
    retryable: false,
  });
  expect(describeQueryError({ status: 429 }, 'Event breakdown')).toMatchObject({
    title: 'Too many requests',
    retryable: true,
  });

  mocks.numeric = {
    total: 0,
    average: Number.NaN,
    median: 12,
    p95: Number.POSITIVE_INFINITY,
    min: 1,
    max: 20,
    count: 1,
  };
  render(<NumericPropertyStats websiteId="website-1" eventName="render" propertyName="ms" />);
  expect(screen.getAllByText('—').length).toBe(2);
  expect(screen.getByText('1 numeric sample')).toBeInTheDocument();
});
