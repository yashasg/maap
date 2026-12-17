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
  summaryState.data = { summary: { users: 12, mostUsedSdk: 'Swift', errors: 4 } };
  summaryState.error = null;
  summaryState.isFetching = false;
  document.title = '';
});

test('the dashboard header keeps the localized scope without repeating panel totals', () => {
  const start = +new Date(2026, 2, 20);
  const end = +new Date(2026, 2, 21);
  render(<AppReportHeader websiteId="app-1" name="Field Notes" showSummary={false} />, {
    route: `/websites/app-1?date=range:${start}:${end}`,
    locale: 'de-DE',
  });
  expect(screen.getByTestId('masthead-scope')).toHaveTextContent(/20\. März.*Release data/);
  expect(screen.queryByText('App identities')).not.toBeInTheDocument();
  expect(screen.queryByText('Swift')).not.toBeInTheDocument();
});

test('renders Overview label, browser title, masthead scope line, App identities definition, and reported error count', () => {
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
  const errorsTerm = within(header).getByText('Errors');
  expect(errorsTerm.closest('div')).toHaveTextContent('Errors4');
  expect(within(header).queryByRole('link')).not.toBeInTheDocument();
});

test('uses the translated report name and restores the shell title when leaving reports', () => {
  document.title = 'Workspace | Maap';
  const { unmount } = render(
    <AppReportHeader
      websiteId="app-1"
      name="Field Notes"
      screen="recent-events"
      showSummary={false}
    />,
    { locale: 'de-DE', messages: { appReportsNav: { 'recent-events': 'Letzte Ereignisse' } } },
  );
  expect(document.title).toBe('Letzte Ereignisse — Field Notes | Maap');
  unmount();
  expect(document.title).toBe('Workspace | Maap');
});

test('renders zero error count without hyperlinking to Setup or Errors', () => {
  summaryState.data = { summary: { users: 0, mostUsedSdk: null, errors: 0 } };

  render(<AppReportHeader websiteId="app-1" name="Field Notes" />, {
    route: '/websites/app-1',
  });

  const header = screen.getByRole('banner');
  const errorsTerm = within(header).getByText('Errors');
  expect(errorsTerm.closest('div')).toHaveTextContent('Errors0');
  expect(within(header).queryByRole('link')).not.toBeInTheDocument();
});

test('renders Not available without a link when errors count is null', () => {
  summaryState.data = { summary: { users: 12, mostUsedSdk: 'Swift', errors: null } };

  render(<AppReportHeader websiteId="app-1" name="Field Notes" />, {
    route: '/websites/app-1',
  });

  const header = screen.getByRole('banner');
  expect(within(header).getByText('Not available')).toBeVisible();
  expect(within(header).queryByRole('link')).not.toBeInTheDocument();
});

test('renders persistent Test data only banner with Exit Test Mode action when Test Mode is active', async () => {
  const { user } = render(<AppReportHeader websiteId="app-1" name="Field Notes" />, {
    route: '/websites/app-1?date=30day&testMode=true',
  });

  const banner = within(screen.getByRole('banner')).getByRole('status');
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
