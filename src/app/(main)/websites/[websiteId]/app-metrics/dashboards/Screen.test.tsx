import { useMutation, useQuery } from '@tanstack/react-query';
import { beforeEach, expect, test, vi } from 'vitest';
import { BOARD_TYPES } from '@/lib/boards';
import { render, screen, within } from '@/test/render';
import DashboardsScreen from './Screen';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  push: vi.fn(),
  query: {} as Record<string, string>,
  user: { id: 'user-1', role: 'user', isAdmin: false },
}));

vi.mock('@/app/(main)/boards/BoardProvider', () => ({
  BoardProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/app/(main)/boards/[boardId]/BoardViewBody', () => ({
  BoardViewBody: () => <div>Board body</div>,
}));

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');
  return {
    ...actual,
    useApi: () => ({
      get: mocks.get,
      post: mocks.post,
      useMutation,
      useQuery,
    }),
    useLoginQuery: () => ({ user: mocks.user }),
    useModified: () => ({ modified: 0, touch: vi.fn() }),
    useNavigation: () => ({
      query: mocks.query,
      router: { push: mocks.push },
      renderUrl: (path: string) => path,
      updateParams: (values: Record<string, string | undefined>) => {
        const params = new URLSearchParams(mocks.query);
        for (const [key, value] of Object.entries(values)) {
          if (value) params.set(key, value);
          else params.delete(key);
        }
        return `/websites/app-1/app-reports/dashboards?${params}`;
      },
    }),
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
  mocks.push.mockReset();
  mocks.query = {};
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
});

test('renders saved dashboards in a horizontal switcher bar and marks the selected dashboard', async () => {
  mocks.query = { dashboardId: 'board-1' };
  mocks.get.mockResolvedValue({ data: savedBoards, count: 2, page: 1, pageSize: 100 });
  const { user } = render(<DashboardsScreen websiteId="app-1" />);

  const nav = await screen.findByRole('navigation', { name: 'Saved dashboards' });
  expect(within(nav).getByRole('button', { name: 'Release health' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const second = within(nav).getByRole('button', { name: 'Retention check' });
  expect(second).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('heading', { level: 2, name: 'Dashboards' })).toBeVisible();
  expect(screen.getByRole('heading', { level: 3, name: 'Release health' })).toBeVisible();

  await user.click(second);
  expect(mocks.push).toHaveBeenCalledWith(
    '/websites/app-1/app-reports/dashboards?dashboardId=board-2',
    { scroll: false },
  );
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
