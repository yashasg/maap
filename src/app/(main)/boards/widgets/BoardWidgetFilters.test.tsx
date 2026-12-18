import { beforeEach, expect, test, vi } from 'vitest';
import { setShareData } from '@/store/app';
import { render, screen, waitFor } from '@/test/render';
import { BoardComponentRenderer } from '../[boardId]/BoardComponentRenderer';
import { EventPropertyBreakdown } from './EventPropertyBreakdown';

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

test('groups only mounted breakdowns in the same scope; retries one failed group independently', async () => {
  get.mockImplementation(async (_, params) => {
    if (params.epf1) throw new Error('offline');
    return [
      { propertyName: 'a,b', value: 'trial', total: 3 },
      { propertyName: 'plan', value: 'paid', total: 2 },
    ];
  });
  const props = { websiteId: 'w', eventName: 'finish' };
  const { user } = render(
    <>
      <EventPropertyBreakdown {...props} propertyName="a,b" />
      <EventPropertyBreakdown {...props} propertyName="plan" />
      <EventPropertyBreakdown {...props} propertyName="missing" />
      <EventPropertyBreakdown
        {...props}
        propertyName="plan"
        filters={[{ property: 'platform', operator: 'eq', value: 'web' }]}
      />
    </>,
  );
  expect(await screen.findByText('3 events')).toBeVisible();
  expect(screen.getByText('2 events')).toBeVisible();
  expect(screen.getByText(/No values recorded for missing/)).toBeVisible();
  expect(get).toHaveBeenCalledTimes(2);
  expect(get.mock.calls[0][1]).toMatchObject({
    ...scope,
    propertyName: 'a,b',
    additionalPropertyNames: '["plan","missing"]',
  });
  get.mockResolvedValueOnce([]);
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/No values recorded for plan/)).toBeVisible();
  expect(get.mock.calls[2][1]).toEqual(get.mock.calls[1][1]);
  expect(screen.getByText('2 events')).toBeVisible();
});

test('aborts a grouped fetch only after the last mounted property leaves', async () => {
  const widget = (propertyName: string) => (
    <EventPropertyBreakdown
      key={propertyName}
      websiteId="w"
      eventName="finish"
      propertyName={propertyName}
    />
  );
  const { rerender, unmount } = render(
    <>
      {widget('plan')}
      {widget('seats')}
    </>,
  );
  await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
  const signal = get.mock.calls[0][3];
  rerender(widget('seats'));
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});

test('drops pending work on unmount and bounds requests after an immediate remount', async () => {
  const widget = (index: number) => (
    <EventPropertyBreakdown
      key={index}
      websiteId="w"
      eventName="finish"
      propertyName={`k${index}`}
    />
  );
  const { rerender } = render(widget(100));
  rerender(<div>{Array.from({ length: 17 }, (_, index) => widget(index))}</div>);
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  expect(get.mock.calls[0][1].propertyName).toBe('k0');
  expect(JSON.parse(get.mock.calls[0][1].additionalPropertyNames)).toHaveLength(15);
  expect(get.mock.calls[1][1]).toMatchObject({ propertyName: 'k16' });
  expect(get.mock.calls[1][1]).not.toHaveProperty('additionalPropertyNames');
});

test('isolates malformed values and does not reuse signed-in data for a share', async () => {
  get.mockResolvedValueOnce([
    { propertyName: 'plan', value: 'paid', total: 5 },
    { propertyName: 'seats', value: {}, total: 4 },
  ]);
  const props = { websiteId: 'w', eventName: 'finish' };
  const { queryClient, unmount } = render(
    <>
      <EventPropertyBreakdown {...props} propertyName="plan" />
      <EventPropertyBreakdown {...props} propertyName="seats" />
    </>,
  );
  expect(await screen.findByText('5 events')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  unmount();
  setShareData({ shareId: 'shared' }, { token: 'share-token' });
  try {
    const shared = render(<EventPropertyBreakdown {...props} propertyName="plan" />, {
      queryClient,
    });
    expect(screen.queryByText('5 events')).not.toBeInTheDocument();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    shared.unmount();
  } finally {
    setShareData(null, null);
  }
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
