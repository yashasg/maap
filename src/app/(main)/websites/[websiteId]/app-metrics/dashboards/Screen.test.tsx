import { useMutation, useQuery } from '@tanstack/react-query';
import { beforeEach, expect, test, vi } from 'vitest';
import { BOARD_TYPES } from '@/lib/boards';
import { getTestRouter } from '@/test/navigation';
import { render, screen, within } from '@/test/render';
import DashboardsScreen from './Screen';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  values: vi.fn(),
  user: { id: 'user-1', role: 'user', isAdmin: false },
}));

vi.mock('@/app/(main)/boards/BoardProvider', () => ({
  BoardProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/app/(main)/boards/[boardId]/BoardViewBody', () => ({
  BoardViewBody: () => <div>Board body</div>,
}));

vi.mock('@/components/hooks/useApi', () => ({
  useApi: () => ({
    get: (path: string, params: object) =>
      path.endsWith('/event-data/values') ? mocks.values(path, params) : mocks.get(path, params),
    post: mocks.post,
    useMutation,
    useQuery,
  }),
}));

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');
  return {
    ...actual,
    useLoginQuery: () => ({ user: mocks.user }),
    useModified: () => ({ modified: 0, touch: vi.fn() }),
    useTeamMembersQuery: () => ({ data: undefined }),
    useWebsiteQuery: () => ({
      data: { id: 'app-1', name: 'Field Notes', domain: 'app.ios', teamId: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    }),
  };
});

const savedBoards = [
  {
    id: 'board-1',
    name: 'Release health',
    description: 'Post-release overview',
    type: BOARD_TYPES.website,
    parameters: { websiteId: 'app-1', rows: [] },
  },
  {
    id: 'board-2',
    name: 'Retention check',
    description: '',
    type: BOARD_TYPES.website,
    parameters: { websiteId: 'app-1', rows: [] },
  },
];

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.values.mockReset().mockResolvedValue([{ value: 'iOS' }]);
  mocks.user = { id: 'user-1', role: 'user', isAdmin: false };
});

test('keeps create actions in the header and omits saved-dashboards navigation when empty', async () => {
  mocks.get.mockResolvedValue({ data: [], count: 0, page: 1, pageSize: 100 });
  render(<DashboardsScreen websiteId="app-1" />);

  expect(await screen.findByText('Create your first dashboard')).toBeVisible();
  expect(screen.getByRole('button', { name: 'New Dashboard' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Import Dashboard' })).toBeVisible();
  expect(screen.queryByRole('navigation', { name: 'Saved dashboards' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /sidebar/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Filter' })).not.toBeInTheDocument();
  expect(mocks.values).not.toHaveBeenCalled();
});

const dashboard = '/websites/app-1/app-reports/dashboards?dashboardId=board-1';

test('rejects blank dashboard names and saves a trimmed name in the active app', async () => {
  mocks.get.mockResolvedValue({ data: [], count: 0, page: 1, pageSize: 100 });
  mocks.post.mockResolvedValue({ id: 'board-1' });
  const { user } = render(<DashboardsScreen websiteId="app-1" />, {
    route: `${dashboard}&testMode=true`,
  });
  await user.click(await screen.findByRole('button', { name: 'New Dashboard' }));
  const name = screen.getByRole('textbox', { name: 'Name' });
  await user.type(name, '  ');
  await user.click(screen.getByRole('button', { name: 'Create' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Enter a dashboard name.');
  expect(mocks.post).not.toHaveBeenCalled();
  await user.type(name, 'Release');
  await user.click(screen.getByRole('button', { name: 'Create' }));
  expect(mocks.post).toHaveBeenCalledWith(
    '/boards',
    expect.objectContaining({
      name: 'Release',
      parameters: expect.objectContaining({ websiteId: 'app-1' }),
    }),
  );
  expect(getTestRouter().push).toHaveBeenCalledWith(`${dashboard}&testMode=true`, {
    scroll: false,
  });
});

test('renders saved dashboards in a horizontal switcher bar and marks the selected dashboard', async () => {
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2, page: 1, pageSize: 100 });
  const { user } = render(<DashboardsScreen websiteId="app-1" />, { route: dashboard });

  const nav = await screen.findByRole('navigation', { name: 'Saved dashboards' });
  expect(within(nav).getByRole('button', { name: 'Release health' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const second = within(nav).getByRole('button', { name: 'Retention check' });
  expect(second).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('heading', { level: 2, name: 'Dashboards' })).toBeVisible();
  expect(screen.getByRole('heading', { level: 3, name: 'Release health' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Filter' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Previous period' })).not.toBeInTheDocument();
  expect(screen.queryByRole('group', { name: 'Platform' })).not.toBeInTheDocument();

  await user.click(second);
  expect(getTestRouter().push).toHaveBeenCalledWith(
    '/websites/app-1/app-reports/dashboards?dashboardId=board-2',
    { scroll: false },
  );
});

test('switches only platform properties, including for view-only users', async () => {
  mocks.user.role = 'view-only';
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2 });
  mocks.values.mockResolvedValue([
    { value: 'iOS' },
    { value: 'web' },
    { value: 'web' },
    { value: null },
  ]);
  const route = `${dashboard}&testMode=true&country=US&epf0=1.eq.platform.iOS&epf2=2.gt.score.1.5&spf0=1.eq.plan.pro`;
  const { user } = render(<DashboardsScreen websiteId="app-1" />, { route });
  const platform = within(await screen.findByRole('group', { name: 'Platform' }));
  expect(platform.getByRole('button', { name: 'iOS' })).toHaveAttribute('aria-pressed', 'true');
  expect(mocks.values).toHaveBeenCalledWith(
    '/websites/app-1/event-data/values',
    expect.objectContaining({
      propertyName: 'platform',
      dataType: 1,
      tag: 'test',
      country: 'US',
      epf0: '2.gt.score.1.5',
    }),
  );
  expect(mocks.values.mock.calls[0][1]).not.toHaveProperty('epf1');
  const pushedParams = () =>
    Object.fromEntries(
      new URL(getTestRouter().push.mock.calls.at(-1)[0], 'http://localhost').searchParams,
    );
  const preserved = {
    dashboardId: 'board-1',
    testMode: 'true',
    country: 'US',
    epf0: '2.gt.score.1.5',
    spf0: '1.eq.plan.pro',
  };
  await user.click(platform.getByRole('button', { name: 'Web' }));
  expect(pushedParams()).toEqual({ ...preserved, epf1: '1.eq.platform.web' });
  await user.click(platform.getByRole('button', { name: 'All' }));
  expect(pushedParams()).toEqual(preserved);
  expect(mocks.post).not.toHaveBeenCalled();
});

test('applies typed filters, removes chips by keyboard and clears without losing dashboard scope', async () => {
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2 });
  const scope = `${dashboard}&date=30day&unit=day&offset=-1&compare=yoy&testMode=true`;
  const route = `${scope}&epf0=2.gt.score.1.5&epf1=1.eq.platform.web`;
  const { user } = render(<DashboardsScreen websiteId="app-1" />, { route });
  await user.click(await screen.findByRole('button', { name: 'Filter' }));
  expect(await screen.findByRole('tab', { name: 'Event Properties' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(getTestRouter().push).toHaveBeenLastCalledWith(route);
  screen.getByRole('button', { name: /Remove Event Properties: score/ }).focus();
  await user.keyboard('{Enter}');
  expect(getTestRouter().push).toHaveBeenLastCalledWith(`${scope}&epf0=1.eq.platform.web`);
  await user.click(screen.getByRole('button', { name: 'Clear all' }));
  expect(getTestRouter().push).toHaveBeenLastCalledWith(scope);
  expect(mocks.post).not.toHaveBeenCalled();
});

test('keeps a large platform list in a menu and preserves the literal value selected', async () => {
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2 });
  mocks.values.mockResolvedValue([
    null,
    { value: 'All' },
    { value: 'iOS' },
    { value: 'web' },
    { value: 'Android' },
    ...Array.from({ length: 50 }, (_, i) => ({ value: `device ${i}` })),
  ]);
  const { user } = render(<DashboardsScreen websiteId="app-1" />, { route: dashboard });
  const group = within(await screen.findByRole('group', { name: 'Platform' }));
  expect(group.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  expect(group.getByRole('button', { name: '"All"' })).toHaveAttribute('aria-pressed', 'false');
  expect(group.queryByText('device 49')).not.toBeInTheDocument();
  await user.click(group.getByRole('button', { name: 'More' }));
  await user.click(await screen.findByText('device 49'));
  const url = new URL(getTestRouter().push.mock.calls.at(-1)[0], 'http://localhost');
  expect(url.searchParams.get('epf0')).toBe('1.eq.platform.device 49');
});

test('recovers from unavailable shortcuts without hiding active filters or the dashboard', async () => {
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2 });
  mocks.values
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce([{ value: 'iOS' }, { value: 'web' }]);
  const { user } = render(<DashboardsScreen websiteId="app-1" />, {
    route: `${dashboard}&epf0=1.eq.platform.web`,
  });
  expect(await screen.findByText('Could not load platforms.')).toBeVisible();
  expect(screen.getByText('Board body')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Clear all' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('button', { name: 'Web' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('does not offer retry for denied platform lookups', async () => {
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2 });
  mocks.values.mockRejectedValue(Object.assign(new Error(), { status: 403 }));
  render(<DashboardsScreen websiteId="app-1" />, { route: dashboard });
  expect(await screen.findByText(/don’t have access to platform values/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
});

test('offers retry recovery when saved dashboards fail to load', async () => {
  mocks.get
    .mockRejectedValueOnce(new Error('Network unavailable'))
    .mockResolvedValueOnce({ data: savedBoards, count: 2, page: 1, pageSize: 100 });
  const { user } = render(<DashboardsScreen websiteId="app-1" />);

  expect(await screen.findByText('Dashboards could not be loaded')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('navigation', { name: 'Saved dashboards' })).toBeVisible();
});

test('hides creation buttons for view-only users while preserving saved dashboard selection', async () => {
  mocks.user = { id: 'user-2', role: 'view-only', isAdmin: false };
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2, page: 1, pageSize: 100 });
  render(<DashboardsScreen websiteId="app-1" />);

  expect(await screen.findByRole('navigation', { name: 'Saved dashboards' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'New Dashboard' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Import Dashboard' })).not.toBeInTheDocument();
  expect(screen.getByText('Choose a saved dashboard above.')).toBeVisible();
});
