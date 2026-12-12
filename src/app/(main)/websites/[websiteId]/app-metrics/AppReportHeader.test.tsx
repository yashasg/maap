import { beforeEach, expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen, within } from '@/test/render';
import { AppReportHeader } from './AppReportHeader';

const refetch = vi.fn();
const summaryState = vi.hoisted(() => ({
  data: { summary: { users: 12, mostUsedSdk: 'Swift', errors: null as number | null } } as
    | { summary: { users: number; mostUsedSdk: string | null; errors: number | null } }
    | undefined,
  error: null as Error | null,
  isFetching: false,
}));

vi.mock('@/components/hooks/queries/useAnalyticsQuery', () => ({
  useAnalyticsQuery: () => ({
    data: summaryState.data,
    error: summaryState.error,
    isFetching: summaryState.isFetching,
    refetch,
  }),
}));

beforeEach(() => {
  refetch.mockClear();
  summaryState.data = { summary: { users: 12, mostUsedSdk: 'Swift', errors: null } };
  summaryState.error = null;
  summaryState.isFetching = false;
  document.title = '';
});

test('renders Overview label, browser title, masthead scope line, App identities definition, and Errors link', () => {
  render(<AppReportHeader websiteId="app-1" name="Field Notes" />, {
    route: '/websites/app-1?date=30day',
  });

  const header = screen.getByRole('banner');
  expect(within(header).getByRole('heading', { name: 'Field Notes' })).toBeVisible();
  expect(within(header).getByText('Overview')).toBeVisible();
  expect(document.title).toBe('Overview — Field Notes | Maap');
  expect(within(header).getByTestId('masthead-scope')).toHaveTextContent('Release data');
  expect(within(header).getByText('App identities')).toBeVisible();
  expect(within(header).getByText('Distinct clientUser IDs reported by the SDK')).toBeVisible();
  expect(within(header).getByText('Tracked on Errors report')).toBeVisible();
  expect(within(header).getByRole('link', { name: 'View Errors' })).toHaveAttribute(
    'href',
    '/websites/app-1/app-reports/errors?date=30day',
  );
});

test('links to Setup when no SDK data has been received yet', () => {
  summaryState.data = { summary: { users: 0, mostUsedSdk: null, errors: null } };

  render(<AppReportHeader websiteId="app-1" name="Field Notes" />, {
    route: '/websites/app-1',
  });

  const header = screen.getByRole('banner');
  expect(within(header).getByText('No SDK data yet')).toBeVisible();
  expect(within(header).getByRole('link', { name: 'Open Setup' })).toHaveAttribute(
    'href',
    '/websites/app-1/app-reports/setup',
  );
});

test('renders persistent Test data only banner with Exit Test Mode action when Test Mode is active', async () => {
  const { user } = render(<AppReportHeader websiteId="app-1" name="Field Notes" />, {
    route: '/websites/app-1?date=30day&testMode=true',
  });

  const banner = screen.getByRole('status');
  expect(banner).toHaveTextContent('Test data only');
  expect(screen.getByTestId('masthead-scope')).toHaveTextContent('Test data');

  await user.click(within(banner).getByRole('button', { name: 'Exit Test Mode' }));
  expect(getTestRouter().push).toHaveBeenLastCalledWith('/websites/app-1?date=30day');
});

test('renders summary-only error state with Retry action when summary query fails', async () => {
  summaryState.data = undefined;
  summaryState.error = new Error('Summary failed');

  const { user } = render(<AppReportHeader websiteId="app-1" name="Field Notes" />);

  const status = screen.getByRole('status');
  expect(status).toHaveTextContent(
    'App summary couldn’t load. Report data below is still available.',
  );
  await user.click(within(status).getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});
