import { act, fireEvent } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen, within } from '@/test/render';
import { AppReportControls } from '../AppReportControls';
import OverviewScreen from './Screen';

const refetch = vi.fn();
const refetchSettings = vi.fn();
const refetchAnnotations = vi.fn();
const overviewState = vi.hoisted(() => ({
  hasData: true,
  empty: false,
  eventsOnly: false,
  error: null as Error | null,
  compareError: null as Error | null,
  annotationError: null as Error | null,
  days: undefined as Array<{ x: string; y: number }> | undefined,
  compareDays: undefined as Array<{ x: string; y: number }> | undefined,
  isLoading: false,
  isFetching: false,
  annotations: [] as Array<{ id: string; date: string; note: string }>,
}));
const settings = vi.hoisted(() => ({
  overviewLayout: 'application' as 'application' | 'website',
  colorScheme: 'default' as 'default' | 'vibrant' | 'high-contrast' | 'emo',
  isLoading: false,
  isFetching: false,
  hasData: true,
  error: null as Error | null,
}));

vi.mock('@/components/hooks/queries/useAppSettingsQuery', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/components/hooks/queries/useAppSettingsQuery')>();
  return {
    ...actual,
    useAppSettingsQuery: () => ({
      data: settings.hasData
        ? {
            websiteId: 'website-1',
            canWrite: true,
            revenueDisplayMode: 'none',
            overviewLayout: settings.overviewLayout,
            colorScheme: settings.colorScheme,
          }
        : undefined,
      error: settings.error,
      isLoading: settings.isLoading,
      isFetching: settings.isFetching,
      refetch: refetchSettings,
    }),
  };
});

vi.mock('@/components/hooks/queries/useWebsiteAnnotationsQuery', () => ({
  useWebsiteAnnotationsQuery: () => ({
    data: { data: overviewState.annotations },
    error: overviewState.annotationError,
    refetch: refetchAnnotations,
    isLoading: false,
    isFetching: false,
  }),
}));

vi.mock('@/components/hooks/queries/useAnalyticsQuery', () => ({
  useAnalyticsQuery: (
    _path: string,
    params: { startDate?: Date; endDate?: Date; comparison?: string },
    options?: { enabled?: boolean },
  ) => {
    if (options?.enabled === false) {
      return { data: undefined, error: null, isLoading: false, isFetching: false, refetch };
    }
    if (params.comparison === 'true' && params.startDate && params.endDate) {
      return {
        data: overviewState.hasData
          ? {
              identity: 'clientUser',
              range: {
                startAt: '2026-11-15T00:00:00.000Z',
                endAt: '2026-11-17T23:59:59.999Z',
                timezone: 'America/Los_Angeles',
              },
              summary: {
                users: 2,
                usersLastHour: 0,
                events: 8,
                errors: null,
                mostUsedSdk: 'TelemetryDeckSwift',
              },
              dailyUsers: overviewState.compareDays ?? [
                { x: '2026-11-15', y: 1 },
                { x: '2026-11-16', y: 1 },
                { x: '2026-11-17', y: 2 },
              ],
              retention: [
                { day: 1, eligibleUsers: 1, returningUsers: 0, percentage: 0 },
                { day: 7, eligibleUsers: 0, returningUsers: 0, percentage: null },
                { day: 14, eligibleUsers: 0, returningUsers: 0, percentage: null },
              ],
              dimensions: {
                sdkName: [{ value: 'TelemetryDeckSwift', users: 2 }],
                sdkVersion: [{ value: '2.5.0', users: 2 }],
                appVersion: [{ value: '1.9.0', users: 2 }],
                buildNumber: [{ value: '190', users: 2 }],
                systemVersion: [{ value: 'iOS 18.3.2', users: 2 }],
              },
            }
          : undefined,
        error: overviewState.compareError,
        isLoading: false,
        isFetching: false,
        refetch,
      };
    }
    if (overviewState.empty) {
      return {
        data: {
          identity: 'clientUser',
          range: {
            startAt: '2026-11-18T00:00:00.000Z',
            endAt: '2026-11-20T23:59:59.999Z',
            timezone: 'America/Los_Angeles',
          },
          summary: {
            users: 0,
            usersLastHour: 0,
            events: overviewState.eventsOnly ? 10 : 0,
            errors: null,
            mostUsedSdk: null,
          },
          dailyUsers: [
            { x: '2026-11-18', y: 0 },
            { x: '2026-11-19', y: 0 },
            { x: '2026-11-20', y: 0 },
          ],
          retention: [
            { day: 1, eligibleUsers: 0, returningUsers: 0, percentage: null },
            { day: 7, eligibleUsers: 0, returningUsers: 0, percentage: null },
            { day: 14, eligibleUsers: 0, returningUsers: 0, percentage: null },
          ],
          dimensions: {
            sdkName: [],
            sdkVersion: [],
            appVersion: [],
            buildNumber: [],
            systemVersion: [],
          },
        },
        error: null,
        isLoading: false,
        isFetching: false,
        refetch,
      };
    }
    return {
      data: overviewState.hasData
        ? {
            identity: 'clientUser',
            range: {
              startAt: '2026-11-18T00:00:00.000Z',
              endAt: '2026-11-20T23:59:59.999Z',
              timezone: 'America/Los_Angeles',
            },
            summary: {
              users: 3,
              usersLastHour: 1,
              events: 11,
              errors: null,
              mostUsedSdk: 'TelemetryDeckSwift',
            },
            dailyUsers: overviewState.days ?? [
              { x: '2026-11-18', y: 1 },
              { x: '2026-11-19', y: 2 },
              { x: '2026-11-20', y: 2 },
            ],
            retention: [
              { day: 1, eligibleUsers: 2, returningUsers: 1, percentage: 50 },
              { day: 7, eligibleUsers: 0, returningUsers: 0, percentage: null },
              { day: 14, eligibleUsers: 0, returningUsers: 0, percentage: null },
            ],
            dimensions: {
              sdkName: [{ value: 'TelemetryDeckSwift', users: 3 }],
              sdkVersion: [{ value: '2.5.0', users: 3 }],
              appVersion: [
                { value: '2.0.0', users: 2 },
                { value: '1.9.0', users: 1 },
              ],
              buildNumber: [
                { value: '200', users: 2 },
                { value: '190', users: 1 },
              ],
              systemVersion: [
                { value: 'iOS 18.4.1', users: 2 },
                { value: 'iOS 18.3.2', users: 1 },
              ],
            },
          }
        : undefined,
      error: overviewState.error,
      isLoading: overviewState.isLoading,
      isFetching: overviewState.isFetching,
      refetch,
    };
  },
}));

beforeEach(() => {
  window.localStorage.clear();
  refetch.mockClear();
  refetchSettings.mockClear();
  refetchAnnotations.mockClear();
  overviewState.hasData = true;
  overviewState.empty = false;
  overviewState.eventsOnly = false;
  overviewState.error = null;
  overviewState.compareError = null;
  overviewState.annotationError = null;
  overviewState.days = undefined;
  overviewState.compareDays = undefined;
  overviewState.isLoading = false;
  overviewState.isFetching = false;
  overviewState.annotations = [];
  settings.overviewLayout = 'application';
  settings.colorScheme = 'default';
  settings.isLoading = false;
  settings.isFetching = false;
  settings.hasData = true;
  settings.error = null;
});

test('renders standardized app-identity metrics, events definition, cohort counts, and version units', () => {
  render(<OverviewScreen websiteId="website-1" />);

  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();
  expect(screen.getByText('App identities in the last hour')).toBeInTheDocument();
  expect(
    screen.getByText('All SDK signals (lifecycle, custom, and error) in selected range'),
  ).toBeInTheDocument();
  expect(screen.getByText('1 of 2 identities returned · 50.0%')).toBeInTheDocument();
  expect(screen.getAllByText('0 eligible identities · —')).toHaveLength(2);
  expect(screen.getByText('2 app identities · 66.7% of selected range')).toBeInTheDocument();
  expect(screen.getByText('1 app identity · 33.3% of selected range')).toBeInTheDocument();
  expect(screen.getAllByText('Release data')).toHaveLength(5);
  expect(screen.queryByText(/^Sessions$/)).not.toBeInTheDocument();
});

test('repeats Test data scope badge in every chart and card header when Test Mode is active', () => {
  render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?testMode=true',
  });

  expect(screen.getByRole('region', { name: 'Overview' })).toHaveAttribute('data-scope', 'test');
  expect(screen.getAllByText('Test data')).toHaveLength(5);
});

test('switches app and system version groupings without changing identity totals', async () => {
  const { user } = render(<OverviewScreen websiteId="website-1" />);

  await user.click(screen.getByRole('button', { name: 'Builds' }));
  expect(screen.getByRole('button', { name: 'Builds', pressed: true })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Versions', pressed: false })).toBeVisible();
  expect(screen.getByText('200')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Minor' }));
  expect(screen.getByText('iOS 18.4')).toBeInTheDocument();
  expect(screen.getByText('iOS 18.3')).toBeInTheDocument();
  expect(screen.getAllByText('3')).not.toHaveLength(0);
});

test('uses a single focusable chart container with keyboard arrow navigation and a data table alternative', async () => {
  const { container, user } = render(<OverviewScreen websiteId="website-1" />);
  const svg = container.querySelector('svg[preserveAspectRatio="none"]');
  expect(svg).toBeInTheDocument();
  expect(svg?.querySelector('text')).toBeNull();
  expect(svg?.querySelector('circle')).toBeNull();

  const chart = screen.getByRole('listbox', { name: 'Daily active app identities' });
  expect(within(chart).queryAllByRole('button')).toHaveLength(0);
  expect(within(chart).getAllByRole('option')).toHaveLength(3);

  act(() => {
    chart.focus();
  });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('status')).toHaveTextContent('Nov 19: 2 app identities');
  await user.keyboard('{End}');
  expect(screen.getByRole('status')).toHaveTextContent('Nov 20: 2 app identities');
  await user.keyboard('{Home}');
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');

  // Verify chart-level nearest-point pointer selection (F15).
  vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 200,
    height: 184,
    right: 200,
    bottom: 184,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  fireEvent.pointerMove(chart, { clientX: 195 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 20: 2 app identities');

  await user.click(screen.getByText('View daily data table'));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Nov 18')).toBeVisible();
  expect(within(table).getByText('Nov 20')).toBeVisible();
});

test('exposes role="group" on segmented controls', () => {
  render(<OverviewScreen websiteId="website-1" />);

  expect(screen.getByRole('group', { name: 'App version grouping' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'System version grouping' })).toBeInTheDocument();
});

test('shows exact localized counts and distinct years in the readout and table', async () => {
  overviewState.days = [{ x: '2027-11-15', y: 12345 }];
  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    locale: 'de-DE',
    route: '/websites/website-1?date=7day&compare=yoy',
  });
  const legend = screen.getByRole('group', { name: 'Chart series' });
  expect(legend).toHaveTextContent('2027');
  expect(legend).toHaveTextContent('2026');
  act(() => screen.getByRole('listbox').focus());
  expect(screen.getByRole('status')).toHaveTextContent(/2027: 12\.345 .*2026: 1/);
  await user.click(screen.getByText('View daily data table'));
  expect(within(screen.getByRole('table')).getByText('12.345')).toBeVisible();
});

test('does not offer an empty chart or table when the daily series is missing', () => {
  overviewState.days = [];
  render(<OverviewScreen websiteId="website-1" />);
  expect(screen.getByText(/No daily data for this period/)).toBeVisible();
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(screen.getByText('Total app identities')).toBeVisible();
});

test('labels summary-only comparisons with the report range in its timezone, without a phantom series', () => {
  overviewState.days = [{ x: '2027-11-15', y: 3 }];
  overviewState.compareDays = [];
  render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=yoy',
  });

  expect(screen.getByText(/App identities moved from/)).toHaveTextContent(
    'vs Nov 14, 2026 – Nov 17, 2026.',
  );
  expect(screen.getByText(/^\+50\.0%/)).toHaveTextContent('in Nov 14, 2026 – Nov 17, 2026');
  expect(screen.getByRole('group', { name: 'Chart series' })).toHaveTextContent(/^Nov 15, 2027$/);
});

test('renders overview metrics immediately while app-settings is loading and reuses cached settings to avoid layout shift', () => {
  window.localStorage.setItem(
    'maap:app-settings:website-1',
    JSON.stringify({ overviewLayout: 'website', colorScheme: 'emo' }),
  );
  settings.isLoading = true;
  settings.isFetching = true;
  settings.hasData = false;

  render(<OverviewScreen websiteId="website-1" />);

  const overview = screen.getByRole('region', { name: 'Overview' });
  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();
  expect(overview).toHaveAttribute('data-overview-layout', 'website');
  expect(overview).toHaveAttribute('data-color-scheme', 'emo');
});

test('surfaces a non-blocking settings failure notice with Retry while keeping Overview usable', async () => {
  settings.hasData = false;
  settings.error = new Error('Settings failed');

  const { user } = render(<OverviewScreen websiteId="website-1" />);

  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('Using default display; settings unavailable.');
  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();

  await user.click(within(notice).getByRole('button', { name: 'Retry' }));
  expect(refetchSettings).toHaveBeenCalledTimes(1);
});

test('renders an Overview-specific error recovery panel preserving scope with a working Retry action', async () => {
  overviewState.hasData = false;
  overviewState.error = new Error('Gateway timeout');

  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?testMode=true',
  });

  const alert = screen.getByRole('alert');
  expect(within(alert).getByRole('heading', { name: 'Couldn’t load Overview' })).toBeVisible();
  expect(alert).toHaveTextContent('Test data');

  await user.click(within(alert).getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

test('applies the persisted overview layout and color scheme as presentation only', () => {
  settings.overviewLayout = 'website';
  settings.colorScheme = 'emo';

  render(<OverviewScreen websiteId="website-1" />);

  const overview = screen.getByRole('region', { name: 'Overview' });
  expect(overview).toHaveAttribute('data-overview-layout', 'website');
  expect(overview).toHaveAttribute('data-color-scheme', 'emo');
  expect(screen.getByText('App identities in the last hour')).toBeInTheDocument();
  expect(screen.queryByText(/^Sessions$/)).not.toBeInTheDocument();
});

test('refreshes both periods without hiding loaded results or allowing duplicate requests', async () => {
  const { user, rerender } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });
  const button = screen.getByRole('button', { name: 'Refresh overview' });
  await user.click(button);
  expect(refetch).toHaveBeenCalledTimes(2);
  overviewState.isFetching = true;
  rerender(<OverviewScreen websiteId="website-1" />);
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(button).toHaveTextContent('Refreshing…');
  expect(screen.getByRole('listbox')).toBeVisible();
});

test('shows explicit period comparison labels, KPI deltas, paired chart data, and non-causality reminder', async () => {
  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev&testMode=true',
  });

  const legend = screen.getByRole('group', { name: 'Chart series' });
  expect(within(legend).getByText('Nov 18 – Nov 20')).toBeVisible();
  expect(within(legend).getByText('Nov 15 – Nov 17 (Previous period)')).toBeVisible();
  expect(screen.getByText('+50.0% (+1 vs 2 in Nov 15 – Nov 17)')).toBeInTheDocument();
  expect(screen.getByText('+37.5% (+3 vs 8 in Nov 15 – Nov 17)')).toBeInTheDocument();
  expect(
    screen.getByText(
      'A change after a release or across periods shows timing, not proof the release caused it.',
    ),
  ).toBeInTheDocument();

  const chart = screen.getByRole('listbox', { name: 'Daily active app identities' });
  act(() => {
    chart.focus();
  });
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('status')).toHaveTextContent(
    'Nov 19: 2 app identities · vs Nov 16: 1 (+1)',
  );

  await user.click(screen.getByText('View daily data table'));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Nov 16: 1')).toBeVisible();
});

test('renders timeline annotations when present and omits them when empty', async () => {
  const { unmount } = render(<OverviewScreen websiteId="website-1" />);
  expect(screen.queryByRole('list', { name: 'Timeline markers' })).not.toBeInTheDocument();
  unmount();

  overviewState.annotations = [
    { id: 'ann-1', date: '2026-11-19T18:00:00.000Z', note: 'Shipped v2.0.0' },
  ];
  const { user } = render(<OverviewScreen websiteId="website-1" />);
  const markers = screen.getByRole('list', { name: 'Timeline markers' });
  expect(markers).toHaveTextContent('Nov 19 — Shipped v2.0.0');
  await user.click(screen.getByText('View daily data table'));
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
  expect(within(table).getByRole('cell', { name: 'Shipped v2.0.0' })).toHaveAttribute(
    'dir',
    'auto',
  );
  expect(
    screen.getByText(
      'A change after a release or across periods shows timing, not proof the release caused it.',
    ),
  ).toBeInTheDocument();
});

test('toggles period comparison in AppReportControls', async () => {
  const { user, unmount } = render(<AppReportControls websiteId="website-1" compareToggle />, {
    route: '/websites/website-1?date=7day',
  });

  const compareButton = screen.getByRole('button', { name: 'Compare' });
  expect(compareButton).toHaveAttribute('aria-pressed', 'false');
  await user.click(compareButton);
  expect(getTestRouter().push).toHaveBeenLastCalledWith(
    '/websites/website-1?date=7day&compare=prev',
  );

  unmount();
  render(<AppReportControls websiteId="website-1" compareToggle />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });
  const comparingButton = screen.getByRole('button', { name: 'Comparing' });
  expect(comparingButton).toHaveAttribute('aria-pressed', 'true');
  await user.click(comparingButton);
  expect(getTestRouter().push).toHaveBeenLastCalledWith('/websites/website-1?date=7day');
});

test('renders evidence-grounded synthesis items with scoped report links and honest empty fallback', () => {
  const { unmount } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev&testMode=true',
  });

  const synthesis = screen
    .getByRole('heading', {
      name: 'What changed & next to investigate',
    })
    .closest('div')?.parentElement?.parentElement;
  expect(synthesis).not.toBeNull();
  expect(
    screen.getByText(
      /App identities moved from 2 to 3 \(\+50\.0%\) and events moved from 8 to 11 \(\+37\.5%\)/,
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/App version 2\.0\.0 accounts for 2 of 3 app identities \(66\.7%\)/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Day 1 retention is 50\.0% \(1 of 2 eligible identities returned\)/),
  ).toBeInTheDocument();

  const nav = screen.getByRole('navigation', { name: 'Next investigation reports' });
  expect(within(nav).getByRole('link', { name: 'Explore' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/recent-events?date=7day&compare=prev&testMode=true',
  );
  expect(within(nav).getByRole('link', { name: 'Metrics' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/devices?date=7day&compare=prev&testMode=true',
  );
  expect(within(nav).getByRole('link', { name: 'Customers' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/retention?date=7day&compare=prev&testMode=true',
  );
  expect(within(nav).getByRole('link', { name: 'Versions' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/versions?date=7day&compare=prev&testMode=true',
  );

  unmount();
  overviewState.empty = true;
  render(<OverviewScreen websiteId="website-1" />);
  expect(
    screen.getByText(
      'No app identities or events were recorded in this range. Inspect Recent Events or check SDK setup if you expected traffic.',
    ),
  ).toBeInTheDocument();
});

test('keeps a tapped day readable after touch release until dismissed', async () => {
  const { user } = render(<OverviewScreen websiteId="website-1" />);
  const plot = screen.getByRole('listbox');
  act(() => plot.focus());
  const touch = { pointerId: 1, pointerType: 'touch' };
  fireEvent.pointerDown(plot, touch);
  fireEvent.pointerUp(plot, touch);
  fireEvent.pointerLeave(plot, touch);
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('does not claim there was no traffic when events arrived without identities', () => {
  overviewState.empty = true;
  overviewState.eventsOnly = true;
  render(<OverviewScreen websiteId="website-1" />);
  expect(screen.getByText(/enough detail to summarize/)).toBeVisible();
  expect(screen.queryByText(/No app identities or events/)).not.toBeInTheDocument();
});

test('isolates active drag pointer and recovers cleanly after pointercancel and window blur', () => {
  render(<OverviewScreen websiteId="website-1" />);

  const plot = screen.getByRole('listbox', { name: 'Daily active app identities' });
  vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 200,
    height: 100,
    right: 200,
    bottom: 100,
    x: 0,
    y: 0,
    toJSON: () => {},
  });

  // Start drag with pointer 1 at the first day (x=0 -> Nov 18)
  fireEvent.pointerDown(plot, { pointerId: 1, pointerType: 'touch', clientX: 0 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');

  // Second finger touches and moves to the last day (x=200 -> Nov 20) — must be ignored
  fireEvent.pointerDown(plot, { pointerId: 2, pointerType: 'touch', clientX: 200 });
  fireEvent.pointerMove(plot, { pointerId: 2, pointerType: 'touch', clientX: 200 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');

  // Browser cancels pointer 1 gesture -> clears selection cleanly
  fireEvent.pointerCancel(plot, { pointerId: 1, pointerType: 'touch' });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();

  // Subsequent drag works immediately without reload, and window blur clears it
  fireEvent.pointerDown(plot, { pointerId: 3, pointerType: 'touch', clientX: 200 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 20: 2 app identities');
  act(() => {
    window.dispatchEvent(new Event('blur'));
  });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('shows non-blocking retry notice when comparison query fails while primary overview loads', async () => {
  overviewState.compareError = new Error('Comparison timeout');
  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });

  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('Comparison period unavailable; showing selected period only.');
  expect(screen.queryByText(/App identities moved from/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Nov 15 – Nov 17/)).not.toBeInTheDocument();
  const retry = within(notice).getByRole('button', { name: 'Retry' });
  await user.click(retry);
  expect(refetch).toHaveBeenCalledTimes(1);
});

test('marks cached results as stale and restores comparisons after a successful refresh', async () => {
  overviewState.error = new Error('Offline');
  const { user, rerender } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });
  expect(screen.getByRole('status')).toHaveTextContent('Showing the last available data');
  expect(screen.getByRole('listbox')).toBeVisible();
  expect(screen.queryByText(/App identities moved from/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(2);
  overviewState.error = null;
  rerender(<OverviewScreen websiteId="website-1" />);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.getByText(/App identities moved from/)).toBeVisible();
});

test('retries missing timeline markers without refreshing the chart', async () => {
  overviewState.annotationError = new Error('Offline');
  const { user } = render(<OverviewScreen websiteId="website-1" />);
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('Timeline markers couldn’t load');
  await user.click(within(notice).getByRole('button', { name: 'Retry' }));
  expect(refetchAnnotations).toHaveBeenCalledTimes(1);
  expect(refetch).not.toHaveBeenCalled();
});
