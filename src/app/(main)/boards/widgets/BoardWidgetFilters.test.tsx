import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { BoardComponentRenderer } from '../[boardId]/BoardComponentRenderer';

const get = vi.fn();
const widgets = vi.hoisted(() => ({ map: vi.fn(), traffic: vi.fn() }));
const properties = { epf0: '1.eq.platform.iOS', epf2: '1.eq.user%2Eplan.pro' };
const scope = { ...properties, tag: 'test' };
let filters: Record<string, string>;

vi.mock('@/components/metrics/WorldMap', () => {
  widgets.map();
  return { WorldMap: () => <div>Map</div> };
});
vi.mock('@/components/metrics/WeeklyTraffic', () => {
  widgets.traffic();
  return { WeeklyTraffic: () => <div>Weekly</div> };
});

vi.mock('@/components/hooks/useApi', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  return { useApi: () => ({ get, useQuery }) };
});
vi.mock('@/components/hooks/useFilterParameters', () => ({
  useFilterParameters: () => filters,
}));
vi.mock('@/components/hooks/useDateParameters', () => ({
  useDateParameters: () => ({ startAt: 100, endAt: 200, timezone: 'UTC', unit: 'day' }),
}));

beforeEach(() => {
  filters = scope;
  get.mockReset().mockReturnValue(new Promise(() => {}));
});

test('loads only the selected visualization without hiding adjacent board content', async () => {
  expect(widgets.map).not.toHaveBeenCalled();
  render(
    <>
      <BoardComponentRenderer websiteId="w" config={{ type: 'WorldMap' }} />
      <BoardComponentRenderer config={{ type: 'TextBlock', props: { text: 'Board notes' } }} />
    </>,
  );
  expect(screen.getByText('Board notes')).toBeVisible();
  expect(screen.getByRole('progressbar')).toBeVisible();
  expect(await screen.findByText('Map')).toBeVisible();
  expect(widgets.traffic).not.toHaveBeenCalled();
});

test('distinguishes unsupported widgets, missing websites and standalone text without fetching', () => {
  render(
    <>
      <BoardComponentRenderer config={{ type: 'RetiredWidget' }} />
      <BoardComponentRenderer config={{ type: 'EventStatCard' }} />
      <BoardComponentRenderer config={{ type: 'TextBlock', props: { text: 'Board notes' } }} />
    </>,
  );
  expect(screen.getByText('Unknown component: RetiredWidget')).toBeVisible();
  expect(screen.getByText('Select a website')).toBeVisible();
  expect(screen.getByText('Board notes')).toBeVisible();
  expect(get).not.toHaveBeenCalled();
});

test('combines sparse dashboard filters with each side of a ratio, series and breakdowns', async () => {
  const local = [{ property: 'platform', operator: 'eq', value: 'web' }];
  const dimension = { eventName: 'finish', propertyName: 'duration' };
  const props = { ...dimension, filters: local };
  const { queryClient, unmount } = render(
    <>
      <BoardComponentRenderer
        websiteId="w"
        config={{
          type: 'EventStatCard',
          props: {
            ...props,
            mode: 'ratio',
            denominatorEventName: 'start',
            denominatorFilters: [{ property: 'trial', operator: 'eq', value: 'true', dataType: 3 }],
          },
        }}
      />
      <BoardComponentRenderer
        websiteId="w"
        config={{
          type: 'EventsChart',
          props: { eventNames: ['finish', 'start'], groupByProperty: 'duration', filters: local },
        }}
      />
      <BoardComponentRenderer websiteId="w" config={{ type: 'EventPropertyBreakdown', props }} />
      <BoardComponentRenderer websiteId="w" config={{ type: 'NumericPropertyStats', props }} />
      <BoardComponentRenderer websiteId="w" config={{ type: 'RealtimeActiveUsers' }} />
      <BoardComponentRenderer websiteId="w" config={{ type: 'AppReportPanel' }} />
    </>,
  );
  const dates = { startAt: 100, endAt: 200, timezone: 'UTC' };
  const combined = { ...dates, ...scope, epf1: '1.eq.platform.web' };
  const requests = [
    ['/websites/w/events/stats', { ...combined, event: 'eq.finish' }],
    [
      '/websites/w/events/stats',
      { ...dates, ...scope, epf1: '3.eq.trial.true', event: 'eq.start' },
    ],
    [
      '/websites/w/events/series',
      { ...combined, event: 'eq.finish,start', unit: 'day', groupByProperty: 'duration' },
    ],
    ['/websites/w/event-data/values', { ...combined, ...dimension }],
    [
      '/websites/w/event-data-pivot/numeric-stats',
      { ...dates, ...scope, ...dimension, pf_platform: '1.eq.web' },
    ],
    ['/websites/w/active', scope],
    [
      '/websites/w/app-reports/versions',
      { ...dates, ...properties, unit: 'day', dimension: 'appVersion', testMode: 'true' },
    ],
  ];
  const stat = screen.getByRole('status', { name: 'Loading event statistic' });
  expect(stat.querySelector('progress')).toBeInTheDocument();
  expect(screen.getByRole('status', { name: 'Loading event property breakdown' })).toBeVisible();
  expect(get).toHaveBeenCalledWith(
    '/websites/w/event-data/values',
    expect.objectContaining(dimension),
    undefined,
    expect.any(AbortSignal),
  );
  await waitFor(() => expect(get).toHaveBeenCalledTimes(requests.length));
  const keys = queryClient
    .getQueryCache()
    .getAll()
    .map(query => query.queryKey.at(-1));
  for (const [path, params] of requests) {
    expect(get).toHaveBeenCalledWith(path, params, undefined, expect.any(AbortSignal));
    expect(keys).toContainEqual(expect.objectContaining(params));
  }
  unmount();
  expect(get.mock.calls.filter(call => call[3]?.aborted)).toHaveLength(requests.length);
});

test('shares pending overview reads until the last widget changes scope', () => {
  const panel = (websiteId: string) => (
    <BoardComponentRenderer
      websiteId={websiteId}
      config={{ type: 'AppReportPanel', props: { report: 'overview' } }}
    />
  );
  const { rerender } = render(
    <>
      {panel('a')}
      {panel('a')}
    </>,
  );
  expect(get).toHaveBeenCalledTimes(1);
  rerender(
    <>
      {panel('a')}
      {panel('b')}
    </>,
  );
  expect(get).toHaveBeenCalledTimes(2);
  expect(get.mock.calls[0][3]?.aborted).toBe(false);
  filters = {};
  rerender(panel('b'));
  expect(get).toHaveBeenCalledTimes(3);
  expect(get.mock.calls.map(call => call[3].aborted)).toEqual([true, true, false]);
});

test('shares a count with a ratio denominator but keeps filtered counts separate', async () => {
  get.mockImplementation((_, params) => ({
    data: { events: params.epf1 ? 2 : 5 },
  }));
  const count = { eventName: 'start' };
  render(
    <>
      <BoardComponentRenderer websiteId="w" config={{ type: 'EventStatCard', props: count }} />
      <BoardComponentRenderer
        websiteId="w"
        config={{
          type: 'EventStatCard',
          props: {
            ...count,
            mode: 'ratio',
            filters: [{ property: 'trial', operator: 'eq', value: 'true' }],
            denominatorEventName: 'start',
          },
        }}
      />
    </>,
  );
  expect(await screen.findByText('40.0%')).toBeVisible();
  expect(get).toHaveBeenCalledTimes(2);
});

test('does not fetch counts while a ratio is missing its denominator', () => {
  render(
    <BoardComponentRenderer
      websiteId="w"
      config={{ type: 'EventStatCard', props: { mode: 'ratio', eventName: 'finish' } }}
    />,
  );
  expect(screen.getByText('Configure ratio')).toBeVisible();
  expect(get).not.toHaveBeenCalled();
});

test('hides the previous audience while a filtered metrics table loads', async () => {
  filters = {};
  get.mockResolvedValueOnce([{ x: 'Unfiltered row', y: 42 }]);
  const table = () => (
    <BoardComponentRenderer
      websiteId="w"
      config={{ type: 'MetricsTable', props: { type: 'event', filterLink: false } }}
    />
  );
  const { rerender } = render(table());
  expect(await screen.findByText('Unfiltered row')).toBeVisible();
  filters = scope;
  rerender(table());
  expect(get).toHaveBeenLastCalledWith(
    '/websites/w/metrics',
    expect.objectContaining(scope),
    undefined,
    expect.any(AbortSignal),
  );
  expect(screen.queryByText('Unfiltered row')).not.toBeInTheDocument();
});

test('retries a failed filtered breakdown without falling back to unfiltered data', async () => {
  get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
  const { user } = render(
    <BoardComponentRenderer
      websiteId="w"
      config={{
        type: 'EventPropertyBreakdown',
        props: { eventName: 'finish', propertyName: 'duration' },
      }}
    />,
  );
  await user.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('No matching events for finish')).toBeVisible();
  expect(get).toHaveBeenCalledTimes(2);
  expect(get.mock.calls[0][1]).toMatchObject(scope);
  expect(get.mock.calls[1].slice(0, 2)).toEqual(get.mock.calls[0].slice(0, 2));
});
