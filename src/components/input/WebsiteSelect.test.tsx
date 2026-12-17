import { beforeEach, expect, test, vi } from 'vitest';
import { buildPath } from '@/lib/url';
import { setTestUrl } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { WebsiteSelect } from './WebsiteSelect';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  query: vi.fn(),
  website: undefined as { name: string } | undefined,
}));

vi.mock('@/components/hooks/useApi', () => ({
  useApi: () => ({
    get: mocks.get,
    useQuery: (options: unknown) => {
      mocks.query(options);
      return { data: undefined, isLoading: false };
    },
  }),
}));
vi.mock('@/components/hooks/useModified', () => ({ useModified: () => ({ modified: 0 }) }));
vi.mock('@/components/hooks', async () => {
  const { useUserWebsitesQuery } = await import('@/components/hooks/queries/useUserWebsitesQuery');

  return {
    useLoginQuery: () => ({ user: { id: 'user-1' } }),
    useMessages: () => ({
      t: (value: string) => value,
      labels: { selectWebsite: 'Select website' },
      messages: { noResultsFound: 'No results found' },
    }),
    useWebsiteQuery: () => ({ data: mocks.website }),
    useUserWebsitesQuery,
  };
});

beforeEach(() => {
  mocks.get.mockReset();
  mocks.query.mockReset();
  mocks.website = undefined;
});

async function requestedPath() {
  await mocks.query.mock.lastCall[0].queryFn();
  const [url, params] = mocks.get.mock.lastCall;

  return buildPath(url, params);
}

test('keeps the all-teams picker request and cache key independent of URL filters', async () => {
  const { rerender } = render(<WebsiteSelect includeTeams onChange={vi.fn()} />);
  const key = mocks.query.mock.lastCall[0].queryKey;

  setTestUrl('/websites?search=Pocket&page=2&orderBy=name&sortDescending=true');
  rerender(<WebsiteSelect includeTeams onChange={vi.fn()} />);

  expect(mocks.query.mock.lastCall[0].queryKey).toEqual(key);
  expect(await requestedPath()).toBe(
    '/users/user-1/websites?search=&pageSize=100&includeTeams=true',
  );
});

test('omits includeTeams from the request when it is false', async () => {
  render(<WebsiteSelect includeTeams={false} onChange={vi.fn()} />);

  expect(await requestedPath()).toBe('/users/user-1/websites?search=&pageSize=100');
});

test('requests only the selected team websites inside a team', async () => {
  render(<WebsiteSelect teamId="team-1" includeTeams={false} onChange={vi.fn()} />);

  expect(await requestedPath()).toBe('/teams/team-1/websites?search=&pageSize=100');
});

test('updates the scoped request while searching', async () => {
  const { user } = render(
    <WebsiteSelect teamId="team-1" includeTeams={false} onChange={vi.fn()} />,
    { route: '/teams/abc/websites?search=Pocket' },
  );

  const key = mocks.query.mock.lastCall[0].queryKey;
  const input = screen.getByRole('combobox');
  await user.click(input);
  await user.type(input, 'billing');

  expect(mocks.query.mock.lastCall[0].queryKey).not.toEqual(key);
  expect(await requestedPath()).toBe('/teams/team-1/websites?search=billing&pageSize=100');
});

test('clears a selected website name when returning to the workspace home', () => {
  mocks.website = { name: 'Deleted app' };
  const { rerender } = render(
    <WebsiteSelect websiteId="website-1" placeholder="Select an app" onChange={vi.fn()} />,
  );

  expect(screen.getByText('Deleted app')).toBeVisible();

  rerender(<WebsiteSelect placeholder="Select an app" onChange={vi.fn()} />);

  expect(screen.queryByText('Deleted app')).not.toBeInTheDocument();
  expect(screen.getByText('Select an app')).toBeVisible();
});
