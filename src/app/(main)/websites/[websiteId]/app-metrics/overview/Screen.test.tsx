import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import OverviewScreen from './Screen';

const refetch = vi.fn();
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
  }),
}));

vi.mock('@/components/hooks/queries/useAnalyticsQuery', () => ({
  useAnalyticsQuery: () => ({
    data: {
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
    },
    error: null,
    isLoading: false,
    isFetching: false,
    refetch,
  }),
}));

beforeEach(() => {
  settings.overviewLayout = 'application';
  settings.colorScheme = 'default';
  settings.isLoading = false;
  settings.isFetching = false;
  settings.hasData = true;
  settings.error = null;
});

test('renders identified-user metrics and never labels sessions as users', () => {
  render(<OverviewScreen websiteId="website-1" />);

  expect(screen.getByRole('heading', { name: 'Daily Active Users' })).toBeInTheDocument();
  expect(screen.getByText('Identified users in the last hour')).toBeInTheDocument();
  expect(screen.getByText('Rolling 60 minutes')).toBeInTheDocument();
  expect(screen.queryByText('Most used SDK')).not.toBeInTheDocument();
  expect(screen.queryByText(/^Sessions$/)).not.toBeInTheDocument();
  expect(screen.getByText('50.0%')).toBeInTheDocument();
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

test('renders chart labels and interactive points outside the stretched plot SVG', async () => {
  const { container, user } = render(<OverviewScreen websiteId="website-1" />);
  const chart = screen.getByRole('img', { name: 'Daily active identified users' });
  const svg = container.querySelector('svg[preserveAspectRatio="none"]');

  expect(chart).toBeInTheDocument();
  expect(svg).toBeInTheDocument();
  expect(svg?.querySelector('text')).toBeNull();
  expect(svg?.querySelector('circle')).toBeNull();

  const firstPoint = screen.getByRole('button', { name: 'Nov 18: 1' });
  expect(firstPoint).toHaveAttribute('title', 'Nov 18: 1');
  expect(screen.getByRole('button', { name: 'Nov 20: 2' })).toBeInTheDocument();

  await user.click(firstPoint);
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1');
});

test('exposes role="group" on segmented controls', () => {
  render(<OverviewScreen websiteId="website-1" />);

  expect(screen.getByRole('group', { name: 'App version grouping' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'System version grouping' })).toBeInTheDocument();
});

test('renders overview metrics immediately while app-settings is still loading', () => {
  settings.isLoading = true;
  settings.isFetching = true;
  settings.hasData = false;

  render(<OverviewScreen websiteId="website-1" />);

  expect(screen.getByRole('heading', { name: 'Daily Active Users' })).toBeInTheDocument();
  expect(screen.getByText('Identified users in the last hour')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Overview' })).toHaveAttribute(
    'data-color-scheme',
    'default',
  );
});

test('applies the persisted overview layout and color scheme as presentation only', () => {
  settings.overviewLayout = 'website';
  settings.colorScheme = 'emo';

  render(<OverviewScreen websiteId="website-1" />);

  const overview = screen.getByRole('region', { name: 'Overview' });
  expect(overview).toHaveAttribute('data-overview-layout', 'website');
  expect(overview).toHaveAttribute('data-color-scheme', 'emo');
  expect(screen.getByText('Identified users in the last hour')).toBeInTheDocument();
  expect(screen.queryByText(/^Sessions$/)).not.toBeInTheDocument();
});
