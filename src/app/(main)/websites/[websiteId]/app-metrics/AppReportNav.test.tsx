import { beforeEach, expect, test, vi } from 'vitest';
import { WebsiteContext } from '@/app/(main)/websites/WebsiteProvider';
import { getTestRouter } from '@/test/navigation';
import { createTestQueryClient, render, screen, waitFor, within } from '@/test/render';
import ar from '../../../../../../public/intl/messages/ar-SA.json';
import de from '../../../../../../public/intl/messages/de-DE.json';
import { WebsiteControls } from '../WebsiteControls';
import { AppReportHeader } from './AppReportHeader';
import { AppReportNav, WebsiteReportNav } from './AppReportNav';
import { AppReportPage } from './AppReportPage';
import { isPropertyPath } from './report-layout';
import { isAppReport } from './sections';

const mockUseAnalyticsQuery = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => unknown>(() => ({
    data: { summary: { users: 12, mostUsedSdk: 'Swift', errors: 5 } },
  })),
);

vi.mock('@/components/hooks/queries/useWebsiteStatsQuery', () => ({
  useWebsiteStatsQuery: () => ({
    data: { visitors: 23, visits: 42, pageviews: 87 },
  }),
}));

vi.mock('@/components/input/WebsiteDateFilter', () => ({
  WebsiteDateFilter: () => <button type="button">Report date</button>,
}));

vi.mock('@/components/hooks/queries/useAnalyticsQuery', () => ({
  useAnalyticsQuery: (...args: unknown[]) => mockUseAnalyticsQuery(...args),
}));

vi.mock('./overview/Screen', () => ({
  default: () => <div>Overview body</div>,
}));

vi.mock('./versions/Screen', () => ({
  default: () => <div>Versions body</div>,
}));

beforeEach(() => {
  mockUseAnalyticsQuery.mockClear();
});

test('every property route uses the shared shell, without matching admin, share or another property', () => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  expect(isPropertyPath(`/websites/${id}`, id)).toBe(true);
  expect(isPropertyPath(`/teams/${id}/websites/${id}/app-reports/versions`, id)).toBe(true);
  expect(isPropertyPath(`/websites/${id}/events`, id)).toBe(true);
  expect(isPropertyPath(`/websites/${id}/sessions/session-id`, id)).toBe(true);
  expect(isPropertyPath(`/websites/${id}/settings/`, id)).toBe(true);
  expect(isPropertyPath(`/settings/websites/${id}`, id)).toBe(false);
  expect(isPropertyPath(`/share/${id}`, id)).toBe(false);
  expect(isPropertyPath(`/websites/${id}-other`, id)).toBe(false);
  expect(isPropertyPath(`/websites/${id}`)).toBe(false);
});

test('website reports share the app shell with real website metrics and scoped navigation', async () => {
  const team = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const root = `/teams/${team}/websites/example`;
  const { user } = render(
    <WebsiteReportNav
      websiteId="example"
      header={<AppReportHeader websiteId="example" name="Kashi Works" nativeApp={false} />}
    >
      Website events
    </WebsiteReportNav>,
    { route: `${root}/events?date=30day&testMode=true&page=3&search=old` },
  );
  const header = screen.getByRole('banner');
  expect(within(header).getByRole('heading', { name: 'Kashi Works' })).toBeVisible();
  expect(within(header).getByText('Visitors')).toBeVisible();
  expect(within(header).getByText('23')).toBeVisible();
  expect(within(header).queryByText('Most used SDK')).not.toBeInTheDocument();
  const tabs = screen.getByRole('navigation', { name: 'Reports' });
  expect(header.nextElementSibling).toBe(tabs);
  expect(within(tabs).getByRole('link', { name: 'Traffic' })).toHaveAttribute(
    'aria-current',
    'location',
  );
  const sidebar = within(screen.getByRole('navigation', { name: 'Traffic reports' }));
  expect(sidebar.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page');
  for (const [name, path] of [
    ['Overview', ''],
    ['Events', '/events'],
    ['Sessions', '/sessions'],
  ]) {
    const url = new URL(
      sidebar.getByRole('link', { name }).getAttribute('href') ?? '',
      'http://localhost',
    );
    expect(url.pathname).toBe(`${root}${path}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ date: '30day', testMode: 'true' });
  }
  expect(within(tabs).getByRole('link', { name: 'Settings' })).toHaveAttribute(
    'href',
    `${root}/settings?date=30day&testMode=true`,
  );
  expect(screen.getByRole('button', { name: 'Test Mode' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByRole('button', { name: 'Test Mode' }));
  expect(getTestRouter().push).toHaveBeenLastCalledWith(`${root}/events?date=30day&search=old`);
});

test('website session deep links retain their section navigation without a misleading date filter', () => {
  render(
    <WebsiteReportNav websiteId="example" header={null}>
      Session activity
    </WebsiteReportNav>,
    { route: '/websites/example/sessions/session-id' },
  );
  const sidebar = within(screen.getByRole('navigation', { name: 'Traffic reports' }));
  expect(sidebar.getByRole('link', { name: 'Sessions' })).toHaveAttribute('aria-current', 'page');
  expect(screen.queryByRole('button', { name: 'Report date' })).not.toBeInTheDocument();
});

test.each([
  ['/websites/example/events', false],
  ['/share/example', true],
])('date controls are not duplicated or removed from public shares: %s', (route, visible) => {
  render(<WebsiteControls websiteId="example" allowFilter={false} />, { route });
  expect(Boolean(screen.queryByRole('button', { name: 'Report date' }))).toBe(visible);
});

test('the app identity and real summary precede the report navigation', () => {
  render(
    <AppReportNav
      websiteId="app"
      screen="overview"
      header={<AppReportHeader websiteId="app" name="Field Notes" />}
    >
      Daily Active Users
    </AppReportNav>,
  );
  const header = screen.getByRole('banner');
  expect(within(header).getByRole('heading', { name: 'Field Notes' })).toBeVisible();
  expect(within(header).getByText('Swift')).toBeVisible();
  expect(within(header).getByText('5')).toBeVisible();
  expect(within(header).queryByRole('link')).not.toBeInTheDocument();
  expect(header.nextElementSibling).toBe(screen.getByRole('navigation', { name: 'App reports' }));
});

test.each([
  ['de-DE', de, 'App-Berichte', 'Kennzahlen', 'Berichte: Kennzahlen', 'Versionen'],
  ['ar-SA', ar, 'تقارير التطبيق', 'المقاييس', 'تقارير المقاييس', 'الإصدارات'],
] as const)(
  'keeps %s navigation and active links localized and scoped',
  (locale, messages, reports, metrics, group, versions) => {
    render(
      <AppReportNav websiteId="app" screen="versions">
        Report
      </AppReportNav>,
      {
        locale,
        messages,
        route: '/websites/app/app-reports/versions?testMode=true',
      },
    );
    const tabs = within(screen.getByRole('navigation', { name: reports }));
    expect(tabs.getByRole('link', { name: metrics })).toHaveAttribute('aria-current', 'location');
    const side = within(screen.getByRole('navigation', { name: group }));
    const active = side.getByRole('link', { name: versions });
    expect(active).toHaveAttribute('aria-current', 'page');
    expect(active).toHaveAttribute('href', '/websites/app/app-reports/versions?testMode=true');
  },
);

test('every Metrics sidebar item is a scoped link that preserves Test Mode and date', () => {
  const team = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const root = `/teams/${team}/websites/example/app-reports/`;
  render(
    <AppReportNav websiteId="example" screen="versions">
      Report
    </AppReportNav>,
    {
      route: `${root}versions?testMode=true&date=30day&page=3`,
    },
  );
  const sidebar = within(screen.getByRole('navigation', { name: 'Metrics reports' }));
  for (const name of ['Devices', 'Versions', 'Errors', 'Localization', 'Accessibility']) {
    const link = sidebar.getByRole('link', { name });
    const url = new URL(link.getAttribute('href') ?? '', 'http://localhost');
    expect(url.pathname).toBe(root + name.toLowerCase());
    expect(Object.fromEntries(url.searchParams)).toEqual({ testMode: 'true', date: '30day' });
    expect(link.getAttribute('aria-current')).toBe(name === 'Versions' ? 'page' : null);
  }
  const top = within(screen.getByRole('navigation', { name: 'App reports' }));
  expect(top.getAllByRole('link')).toHaveLength(5);
  expect(top.getByRole('button', { name: 'Manage' })).toBeVisible();
  expect(top.getByRole('link', { name: 'Explore' }).getAttribute('href')).toContain(
    '/recent-events?',
  );
});

test('Dashboards groups Dashboards and Notebooks in the sidebar while keeping all report routes valid', () => {
  for (const slug of ['overview', 'dashboards', 'notebooks', 'setup', 'settings']) {
    expect(isAppReport(slug)).toBe(true);
  }
  render(
    <AppReportNav websiteId="example" screen="notebooks">
      Notebooks body
    </AppReportNav>,
    { route: '/websites/example/app-reports/notebooks?date=7day' },
  );
  const top = within(screen.getByRole('navigation', { name: 'App reports' }));
  expect(top.getByRole('link', { name: 'Dashboards' })).toHaveAttribute('aria-current', 'location');
  const sidebar = within(screen.getByRole('navigation', { name: 'Dashboards reports' }));
  expect(sidebar.getByRole('link', { name: 'Notebooks' })).toHaveAttribute('aria-current', 'page');
  expect(sidebar.getByRole('link', { name: 'Dashboards' })).toHaveAttribute(
    'href',
    '/websites/example/app-reports/dashboards?date=7day',
  );
});

test('dashboard-only filters do not follow users to reports without filter controls', () => {
  const root = '/websites/example/app-reports/';
  const route = `${root}dashboards?date=7day&dashboardId=abc&epf0=1.eq.platform.web&country=US&tag=eq.test`;
  render(
    <AppReportNav websiteId="example" screen="dashboards">
      Dashboard
    </AppReportNav>,
    { route },
  );
  const nav = within(screen.getByRole('navigation', { name: 'Dashboards reports' }));
  expect(nav.getByRole('link', { name: 'Dashboards' })).toHaveAttribute('href', route);
  expect(nav.getByRole('link', { name: 'Notebooks' })).toHaveAttribute(
    'href',
    `${root}notebooks?date=7day&testMode=true`,
  );
});

test('Manage menu groups Setup and Settings with active state and keyboard navigation', async () => {
  const { user } = render(
    <AppReportNav websiteId="example" screen="setup">
      Setup body
    </AppReportNav>,
    { route: '/websites/example/app-reports/setup?testMode=true&date=30day&page=2' },
  );
  const top = within(screen.getByRole('navigation', { name: 'App reports' }));
  const manageButton = top.getByRole('button', { name: 'Manage' });
  expect(manageButton).toHaveAttribute('aria-current', 'location');

  const requests = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
  manageButton.focus();
  await user.keyboard('{Enter}');
  const menu = screen.getByRole('menu', { name: 'Manage' });
  const setup = within(menu).getByRole('menuitemradio', { name: 'Setup', checked: true });
  expect(setup).toBeVisible();
  // FloatingFocusManager applies initial focus on the next animation frame.
  await new Promise(resolve => window.requestAnimationFrame(resolve));
  await waitFor(() => expect(setup).toHaveFocus());
  await user.keyboard('{ArrowDown}');
  const settings = within(menu).getByRole('menuitemradio', { name: 'Settings', checked: false });
  await waitFor(() => expect(settings).toHaveFocus());
  expect(requests).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(getTestRouter().push).toHaveBeenLastCalledWith(
    '/websites/example/app-reports/settings?testMode=true&date=30day',
  );
});

test('AppReportPage omits summaryOnly on overview and requests summaryOnly=true on other screens', () => {
  const website = {
    id: 'app',
    name: 'Field Notes',
    domain: 'app.ios',
  } as never;
  const { unmount } = render(
    <WebsiteContext.Provider value={website}>
      <AppReportPage websiteId="app" screen="overview" />
    </WebsiteContext.Provider>,
  );
  expect(mockUseAnalyticsQuery).toHaveBeenCalledWith(
    'app-reports/overview',
    { websiteId: 'app' },
    { staleTime: 60_000 },
  );

  unmount();
  mockUseAnalyticsQuery.mockClear();

  render(
    <WebsiteContext.Provider value={website}>
      <AppReportPage websiteId="app" screen="versions" />
    </WebsiteContext.Provider>,
  );
  expect(mockUseAnalyticsQuery).toHaveBeenCalledWith(
    'app-reports/overview',
    { websiteId: 'app', summaryOnly: 'true' },
    { staleTime: 60_000 },
  );
});

test.each(['', '&testMode=true'])('reuses a fresh overview summary for date=7day%s', async mode => {
  const { useAnalyticsQuery: realUseAnalyticsQuery } = await vi.importActual<
    typeof import('@/components/hooks/queries/useAnalyticsQuery')
  >('@/components/hooks/queries/useAnalyticsQuery');
  const fullOverview = {
    summary: { users: 42, mostUsedSdk: 'Kotlin', errors: 3 },
    dailyUsers: [],
  };
  const fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json(fullOverview));
  const queryClient = createTestQueryClient();
  const route = `/websites/app/app-reports/overview?date=7day${mode}`;

  mockUseAnalyticsQuery.mockImplementation((...args) =>
    realUseAnalyticsQuery(...(args as Parameters<typeof realUseAnalyticsQuery>)),
  );
  try {
    const first = render(<AppReportHeader websiteId="app" name="Field Notes" />, {
      queryClient,
      route,
    });
    await waitFor(() => {
      expect(within(screen.getByRole('banner')).getByText('42')).toBeVisible();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const cachedState = queryClient
      .getQueryCache()
      .findAll({ queryKey: ['websites:app-reports/overview'] })[0]?.state;
    expect(cachedState?.dataUpdatedAt).toBeGreaterThan(0);

    first.unmount();
    mockUseAnalyticsQuery.mockClear();

    const second = render(
      <AppReportHeader websiteId="app" name="Field Notes" screen="versions" />,
      {
        queryClient,
        route: `/websites/app/app-reports/versions?date=7day${mode}`,
      },
    );
    const header = screen.getByRole('banner');
    expect(within(header).getByText('42')).toBeVisible();
    expect(within(header).getByText('Kotlin')).toBeVisible();
    expect(within(header).getByText('3')).toBeVisible();
    expect(mockUseAnalyticsQuery).toHaveBeenCalledWith(
      'app-reports/overview',
      { websiteId: 'app', summaryOnly: 'true' },
      {
        staleTime: 60_000,
        initialData: { summary: fullOverview.summary },
        initialDataUpdatedAt: cachedState?.dataUpdatedAt,
      },
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    second.unmount();
    mockUseAnalyticsQuery.mockClear();

    // The other mode must not reuse this overview.
    render(<AppReportHeader websiteId="app" name="Field Notes" screen="versions" />, {
      queryClient,
      route: `/websites/app/app-reports/versions?date=7day${mode ? '' : '&testMode=true'}`,
    });
    expect(mockUseAnalyticsQuery).toHaveBeenCalledWith(
      'app-reports/overview',
      { websiteId: 'app', summaryOnly: 'true' },
      { staleTime: 60_000 },
    );
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
  } finally {
    mockUseAnalyticsQuery.mockImplementation(() => ({
      data: { summary: { users: 12, mostUsedSdk: 'Swift', errors: 5 } },
    }));
  }
});

test('WebsiteDateFilter exposes accessible previous and next period buttons', async () => {
  const { WebsiteDateFilter } = await vi.importActual<
    typeof import('@/components/input/WebsiteDateFilter')
  >('@/components/input/WebsiteDateFilter');
  const { user } = render(<WebsiteDateFilter />, { route: '/websites/example?date=7day' });

  const prevButton = screen.getByRole('button', { name: 'Previous period' });
  const nextButton = screen.getByRole('button', { name: 'Next period' });
  expect(prevButton).toBeVisible();
  expect(nextButton).toBeVisible();

  await user.click(prevButton);
  expect(getTestRouter().push).toHaveBeenLastCalledWith('/websites/example?date=7day&offset=-1');
});
