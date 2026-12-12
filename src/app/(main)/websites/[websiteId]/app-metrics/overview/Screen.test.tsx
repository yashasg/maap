import { act, fireEvent } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, within } from '@/test/render';
import OverviewScreen from './Screen';

const refetch = vi.fn();
const refetchSettings = vi.fn();
const overviewState = vi.hoisted(() => ({
  hasData: true,
  error: null as Error | null,
  isLoading: false,
  isFetching: false,
}));
const settings = vi.hoisted(() => ({
  overviewLayout: 'application' as 'application' | 'website',
  colorScheme: 'default' as 'default' | 'vibrant' | 'high-contrast' | 'emo',
  isLoading: false,
  isFetching: false,
  hasData: true,
  error: null as Error | null,
}));

vi.mock('@/components/hooks/queries/useAppSettingsQuery', () => ({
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
}));

vi.mock('@/components/hooks/queries/useAnalyticsQuery', () => ({
  useAnalyticsQuery: () => ({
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
          dailyUsers: [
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
  }),
}));

beforeEach(() => {
  window.localStorage.clear();
  refetch.mockClear();
  refetchSettings.mockClear();
  overviewState.hasData = true;
  overviewState.error = null;
  overviewState.isLoading = false;
  overviewState.isFetching = false;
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
  expect(screen.getAllByText('Release data')).toHaveLength(4);
  expect(screen.queryByText(/^Sessions$/)).not.toBeInTheDocument();
});

test('repeats Test data scope badge in every chart and card header when Test Mode is active', () => {
  render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?testMode=true',
  });

  expect(screen.getByRole('region', { name: 'Overview' })).toHaveAttribute('data-scope', 'test');
  expect(screen.getAllByText('Test data')).toHaveLength(4);
});

test('switches app and system version groupings without changing identity totals', async () => {
  const { user } = render(<OverviewScreen websiteId="website-1" />);

  await user.click(screen.getByRole('button', { name: 'Builds' }));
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
