import { type ReactNode, useEffect } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { useNavigation } from '@/components/hooks/useNavigation';
import { getTestRouter, setTestUrl } from '@/test/navigation';
import { createTestQueryClient, render, screen } from '@/test/render';
import { App } from './App';
import { SpaRouteView } from './SpaRouteView';

const mocks = vi.hoisted(() => ({
  topNavMounts: 0,
  topNavUnmounts: 0,
  websiteLoading: false,
  websiteData: {} as Record<string, { id: string; name: string; domain: string }>,
}));

vi.mock('./websites/[websiteId]/WebsiteLayout', () => ({
  WebsiteLayout: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./websites/[websiteId]/app-metrics/AppReportPage', () => ({
  PropertyHome: ({ websiteId }: { websiteId: string }) => <h1>Property {websiteId}</h1>,
  AppReportPage: ({ screen }: { screen: string }) => <h1>App report {screen}</h1>,
}));
vi.mock('./websites/[websiteId]/errors/[issueId]/ErrorIssuePage', () => ({
  ErrorIssuePage: ({ issueId }: { issueId: string }) => <h1>Issue {issueId}</h1>,
}));
vi.mock('./websites/[websiteId]/(reports)/performance/PerformancePage', () => ({
  PerformancePage: () => <h1>Core Web Vitals</h1>,
}));
vi.mock('./boards/[boardId]/BoardEditPage', () => ({
  BoardDesignPage: ({ boardId }: { boardId: string }) => <h1>Design {boardId}</h1>,
}));
vi.mock('./boards/[boardId]/edit/BoardEditPage', () => ({
  BoardEditPage: ({ boardId }: { boardId: string }) => <h1>Edit {boardId}</h1>,
}));
vi.mock('./boards/[boardId]/BoardViewPage', () => ({
  BoardViewPage: ({ boardId }: { boardId: string }) => <h1>View {boardId}</h1>,
}));
vi.mock('./MobileNav', () => ({ MobileNav: () => null }));
vi.mock('./SideNav', () => ({ SideNav: () => <aside>SideNav</aside> }));
vi.mock('./UpdateNotice', () => ({ UpdateNotice: () => null }));
vi.mock('./TopNav', () => ({
  TopNav: () => {
    const { router, renderUrl } = useNavigation();
    useEffect(() => {
      mocks.topNavMounts += 1;
      return () => {
        mocks.topNavUnmounts += 1;
      };
    }, []);
    return (
      <nav aria-label="Top navigation">
        <button
          type="button"
          onClick={() => router.push(renderUrl(`/websites/${websiteB}`, false))}
        >
          Switch to App B
        </button>
        <button type="button" onClick={() => router.push(renderUrl('/websites', false))}>
          Back to Workspace
        </button>
      </nav>
    );
  },
}));
vi.mock('@/components/hooks/queries/useWebsiteQuery', () => ({
  useWebsiteQuery: (websiteId?: string) => ({
    data: websiteId ? mocks.websiteData[websiteId] : undefined,
    isLoading: !!websiteId && mocks.websiteLoading && !mocks.websiteData[websiteId],
  }),
}));
vi.mock('@/components/hooks', async () => {
  const { useNavigation } = await import('@/components/hooks/useNavigation');
  return {
    useConfig: () => ({ cloudMode: false }),
    useLoginQuery: () => ({ user: { id: 'user-1' }, isLoading: false, error: null }),
    useNavigation,
    useSubscription: () => ({ billingStatus: 'active', isOwner: true, isLoading: false }),
    useTeamQuery: () => ({ isLoading: false, error: null }),
    useTwoFactorStatusQuery: () => ({ data: undefined }),
  };
});

const teamId = '11111111-1111-4111-8111-111111111111';
const websiteA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const websiteB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const website = `/websites/${websiteA}`;

beforeEach(() => {
  mocks.topNavMounts = 0;
  mocks.topNavUnmounts = 0;
  mocks.websiteLoading = false;
  mocks.websiteData = {
    [websiteA]: { id: websiteA, name: 'App A', domain: 'ios.app.a' },
    [websiteB]: { id: websiteB, name: 'App B', domain: 'ios.app.b' },
  };
});

test.each([
  ['performance', 'Core Web Vitals'],
  ['errors/issue-1', 'Issue issue-1'],
  ['app-reports/accessibility', 'App report accessibility'],
  ['app-reports/recent-events', 'App report recent-events'],
])('renders the requested %s view from the static shell', async (path, title) => {
  render(<SpaRouteView>Website list</SpaRouteView>, { route: `${website}/${path}` });
  expect(await screen.findByRole('heading', { name: title })).toBeVisible();
});

test.each([
  ['', 'View'],
  ['/edit', 'Edit'],
  ['/design', 'Design'],
])('loads the team board%s route without replacing the shell', async (suffix, action) => {
  render(
    <App>
      <SpaRouteView>Workspace</SpaRouteView>
    </App>,
    { route: `/teams/${teamId}/boards/${websiteA}${suffix}` },
  );
  expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
  expect(await screen.findByRole('heading', { name: `${action} ${websiteA}` })).toBeVisible();
  expect(mocks.topNavMounts).toBe(1);
});

test('TopNav switches apps and returns to /websites via history.pushState without unmounting TopNav', async () => {
  const pushSpy = vi.spyOn(window.history, 'pushState');
  const queryClient = createTestQueryClient();
  const renderApp = () => (
    <App>
      <SpaRouteView>
        <h1>Workspace Home</h1>
      </SpaRouteView>
    </App>
  );
  const { user, rerender } = render(renderApp(), { route: website, queryClient });

  expect(screen.getByRole('heading', { name: `Property ${websiteA}` })).toBeVisible();
  expect(mocks.topNavMounts).toBe(1);

  await user.click(screen.getByRole('button', { name: 'Switch to App B' }));
  expect(getTestRouter().push).not.toHaveBeenCalled();
  expect(pushSpy).toHaveBeenCalled();
  expect(window.location.pathname).toBe(`/websites/${websiteB}`);

  // Simulate Next's pathname update after history.pushState
  setTestUrl(`/websites/${websiteB}`);
  rerender(renderApp());
  expect(screen.getByRole('heading', { name: `Property ${websiteB}` })).toBeVisible();
  expect(mocks.topNavMounts).toBe(1);
  expect(mocks.topNavUnmounts).toBe(0);

  await user.click(screen.getByRole('button', { name: 'Back to Workspace' }));
  expect(getTestRouter().push).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe('/websites');

  setTestUrl('/websites');
  rerender(renderApp());
  expect(screen.getByRole('heading', { name: 'Workspace Home' })).toBeVisible();
  expect(mocks.topNavUnmounts).toBe(0);
});

test('renders workspace children for /teams/<uuid>/websites', () => {
  render(
    <SpaRouteView>
      <h1>Team Workspace</h1>
    </SpaRouteView>,
    { route: `/teams/${teamId}/websites` },
  );
  expect(screen.getByRole('heading', { name: 'Team Workspace' })).toBeVisible();
});

test('shows loading on a cold property load and keeps TopNav mounted when switching to an uncached property', () => {
  mocks.websiteLoading = true;
  delete mocks.websiteData[websiteB];

  const { unmount } = render(
    <App>
      <SpaRouteView>
        <h1>Workspace Home</h1>
      </SpaRouteView>
    </App>,
    { route: `/websites/${websiteB}` },
  );

  expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
  expect(mocks.topNavMounts).toBe(0);
  unmount();

  mocks.websiteLoading = false;
  const renderApp = () => (
    <App>
      <SpaRouteView>
        <h1>Workspace Home</h1>
      </SpaRouteView>
    </App>
  );
  const { rerender } = render(renderApp(), { route: `/websites/${websiteA}` });
  expect(mocks.topNavMounts).toBe(1);

  mocks.websiteLoading = true;
  setTestUrl(`/websites/${websiteB}`);
  rerender(renderApp());

  expect(screen.getByRole('navigation', { name: 'Top navigation' })).toBeVisible();
  expect(screen.queryByText('SideNav')).not.toBeInTheDocument();
  expect(mocks.topNavMounts).toBe(1);
  expect(mocks.topNavUnmounts).toBe(0);
});

test('does not activate SPA navigation when SpaRouteView is not mounted', async () => {
  const { user } = render(
    <App>
      <div>Next-rendered page</div>
    </App>,
    { route: website },
  );

  await user.click(screen.getByRole('button', { name: 'Switch to App B' }));
  expect(getTestRouter().push).toHaveBeenCalledWith(`/websites/${websiteB}`);
});
