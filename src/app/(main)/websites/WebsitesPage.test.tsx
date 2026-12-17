import { beforeEach, expect, test, vi } from 'vitest';
import { getTestRouter, setTestUrl } from '@/test/navigation';
import { render, screen, waitFor, within } from '@/test/render';
import { WebsitesPage } from './WebsitesPage';

const moveWebsites = vi.fn();
const createFolder = vi.fn();
const listApps = vi.fn();
const teamQuery = vi.fn();
const metricsQuery = vi.fn();
const saveTimezone = vi.fn();

const websites = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Alpha',
    domain: 'app.ios',
    userId: 'user-1',
  },
  {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Beta',
    domain: 'beta.example',
    userId: 'user-1',
  },
];

vi.mock('@/components/hooks', async () => ({
  ...(await import('@/components/hooks/useNavigation')),
  ...(await import('@/components/hooks/useMessages')),
  useDateParameters: () => ({ startAt: 1, endAt: 2 }),
  useLoginQuery: () => ({ user: { id: 'user-1', username: 'Acme', role: 'admin' } }),
  useLocale: () => ({ dir: 'ltr' }),
  useTeamQuery: () => teamQuery(),
  useTimezone: () => ({ timezone: 'UTC', saveTimezone }),
  useMobile: () => ({ isMobile: false }),
  useUserWebsitesQuery: (_scope, params, options) =>
    options?.enabled === false ? { isPlaceholderData: true } : listApps(params),
}));

vi.mock('@/components/input/WebsiteDateFilter', () => ({
  WebsiteDateFilter: () => <button type="button">Last 30 days</button>,
}));

vi.mock('./WebsiteAddButton', () => ({
  WebsiteAddButton: () => <button type="button">Create new app or website</button>,
}));

vi.mock('./useWorkspaceHome', () => ({
  useWorkspaceAppCount: () => ({ data: websites.length }),
  useWorkspaceCardMetrics: () => metricsQuery(),
  useWorkspaceFolders: () => ({
    folders: [
      { id: 'folder-1', name: 'Production' },
      { id: 'folder-2', name: 'Experiments' },
    ],
    assignments: [{ websiteId: websites[1].id, folderId: 'folder-1' }],
    createFolder: { mutateAsync: createFolder, isPending: false },
    moveWebsites,
  }),
  useWorkspaceHeartbeat: () => ({ data: { ok: true }, isError: false }),
}));

beforeEach(() => {
  moveWebsites.mockReset().mockResolvedValue([]);
  listApps.mockReset().mockImplementation(({ search }) => {
    const data = websites.filter(app => !search || app.name.toLowerCase().includes(search));
    return { data: { data, count: data.length } };
  });
  teamQuery.mockReturnValue({ data: undefined });
  metricsQuery.mockReturnValue({
    data: {
      data: [
        { websiteId: websites[0].id, users: 12, errors: 1 },
        { websiteId: websites[1].id, users: 4, errors: 0 },
      ],
    },
  });
  createFolder.mockReset();
  createFolder.mockResolvedValue({ id: 'folder-2', name: 'Experiments' });
});

function getWebsiteCard(name: string) {
  const card = screen.getAllByTestId('website-card').find(item => item.textContent?.includes(name));

  if (!card) {
    throw new Error(`Could not find website card: ${name}`);
  }

  return card;
}

test('searches timezones and commits the matching IANA identifier by keyboard', async () => {
  const { user } = render(<WebsitesPage />, { route: '/websites' });
  const timezone = screen.getByRole('combobox', { name: 'Timezone' });
  await user.click(timezone);
  await user.keyboard('Tokyo{Enter}');
  expect(saveTimezone).toHaveBeenCalledExactlyOnceWith('Asia/Tokyo');
});

test('renders grouped app cards with live metrics and preserved report controls', () => {
  render(<WebsitesPage />, { route: '/websites?date=30day&testMode=true' });

  expect(screen.getByRole('heading', { name: 'Acme' })).toBeVisible();
  expect(screen.getByText('2 apps and websites')).toBeVisible();
  expect(screen.getByText('TEST DATA')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Test Mode is On', pressed: true })).toBeVisible();
  expect(screen.queryByText('What brought you to Maap?')).not.toBeInTheDocument();

  const alpha = getWebsiteCard('Alpha');
  expect(within(alpha).getByText('Identified users')).toBeVisible();
  expect(within(alpha).getByText('Error events')).toBeVisible();
  expect(within(alpha).getByText('1')).not.toHaveAttribute('data-error');
  expect(within(alpha).getByText('Folder')).toBeVisible();
  expect(alpha.querySelectorAll('a[href]')).toHaveLength(2);
  expect(within(alpha).getByText('Edit').closest('a')).toHaveAttribute(
    'href',
    `/websites/${websites[0].id}/settings?date=30day&testMode=true`,
  );
  expect(within(getWebsiteCard('Beta')).getByText('Sessions')).toBeVisible();
  expect(within(getWebsiteCard('Beta')).getByText('Error events (all modes)')).toBeVisible();
  expect(within(alpha).getByText('12')).toBeVisible();
  expect(within(alpha).getByText('1')).toBeVisible();
  expect(within(alpha).getByRole('link', { name: 'Alpha' })).toHaveAttribute(
    'href',
    `/websites/${websites[0].id}?date=30day&testMode=true`,
  );

  expect(screen.getByText('Production', { selector: 'summary' })).toBeVisible();
  expect(screen.getByRole('article', { name: 'Alpha app' })).toBeVisible();
  expect(screen.getByRole('article', { name: 'Beta website' })).toBeVisible();
});

test('formats card metrics in the workspace locale and distinguishes zero from missing data', () => {
  metricsQuery.mockReturnValue({
    data: { data: [{ websiteId: websites[0].id, users: 1234567, errors: 0 }] },
  });
  render(<WebsitesPage />, { locale: 'de-DE' });
  const card = within(getWebsiteCard('Alpha'));
  expect(card.getByText('1.234.567')).toBeVisible();
  expect(card.getByText('0')).toBeVisible();
  expect(within(getWebsiteCard('Beta')).getAllByText('—')).toHaveLength(2);
});

test.each([
  'APP.MACOS',
  'https://play.google.com/store/apps/details?id=test',
  'https://itunes.apple.com/app/id123',
])('labels %s like the card metrics API', domain => {
  listApps.mockReturnValue({ data: { data: [{ ...websites[0], domain }], count: 1 } });
  render(<WebsitesPage />);
  expect(screen.getByText('Identified users')).toBeVisible();
});

test('only claims zero apps after a successful empty list and hides a conflicting heartbeat', () => {
  listApps.mockReturnValue({ isLoading: true });
  const { rerender } = render(<WebsitesPage />);
  expect(screen.getByText('Loading apps…')).toBeVisible();
  expect(screen.queryByText('0 apps and websites')).not.toBeInTheDocument();
  listApps.mockReturnValue({ isError: true, data: { data: [], count: 0 } });
  rerender(<WebsitesPage />);
  expect(screen.getByRole('alert')).toHaveTextContent('Apps could not be loaded');
  expect(screen.queryByText('0 apps and websites')).not.toBeInTheDocument();
  expect(screen.queryByText('Service is responding')).not.toBeInTheDocument();
  listApps.mockReturnValue({ data: { data: [], count: 0 } });
  rerender(<WebsitesPage />);
  expect(screen.getByText('0 apps and websites')).toBeVisible();
  expect(screen.getByText('Service is responding')).toBeVisible();
  metricsQuery.mockReturnValue({ isError: true });
  rerender(<WebsitesPage />);
  expect(screen.queryByText('Service is responding')).not.toBeInTheDocument();
});

test('keeps retry focus in Apps and announces only recovered metrics in the same scope', async () => {
  const refetch = vi.fn();
  const failure = { isError: true, refetch };
  const success = metricsQuery();
  metricsQuery.mockReturnValue(failure);
  const { user, rerender } = render(<WebsitesPage />, { route: '/websites' });
  const retry = () => screen.getByRole('button', { name: 'Try again' });
  retry().focus();
  await user.keyboard('{Enter}');
  expect(refetch).toHaveBeenCalledOnce();
  metricsQuery.mockReturnValue({ isFetching: true });
  rerender(<WebsitesPage />);
  expect(screen.getByRole('region', { name: 'Apps' })).toHaveFocus();
  expect(screen.queryByText('App metrics updated.')).not.toBeInTheDocument();
  metricsQuery.mockReturnValue(failure);
  rerender(<WebsitesPage />);
  expect(screen.getByRole('alert')).toHaveTextContent('Some app metrics could not be loaded.');
  expect(screen.queryByText('App metrics updated.')).not.toBeInTheDocument();
  await user.click(retry());
  setTestUrl('/websites?testMode=true');
  metricsQuery.mockReturnValue(success);
  rerender(<WebsitesPage />);
  expect(screen.queryByText('App metrics updated.')).not.toBeInTheDocument();
  metricsQuery.mockReturnValue(failure);
  rerender(<WebsitesPage />);
  await user.click(retry());
  const link = screen.getByRole('link', { name: 'Alpha' });
  link.focus();
  metricsQuery.mockReturnValue(success);
  rerender(<WebsitesPage />);
  expect(screen.getByText('App metrics updated.')).toHaveAttribute('role', 'status');
  expect(link).toHaveFocus();
});

test('debounces search results and clears only search and paging', async () => {
  const path = '/teams/abc/websites?date=30day&testMode=true&tag=test';
  const { user, rerender } = render(<WebsitesPage />, { route: `${path}&search=beta` });
  expect(screen.getByText('1 of 2 apps and websites')).toBeVisible();
  listApps.mockClear();
  setTestUrl(`${path}&search=mis`);
  rerender(<WebsitesPage />);
  setTestUrl(`${path}&search=missing&page=2`);
  rerender(<WebsitesPage />);
  expect(listApps).not.toHaveBeenCalled();
  expect(screen.getByText('Loading apps…')).toBeVisible();
  expect(await screen.findByText('0 of 2 apps and websites')).toBeVisible();
  expect(listApps).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ search: 'missing' }));
  await user.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(getTestRouter().replace).toHaveBeenCalledWith(path);
});

test('uses server pages, not partial folder totals or selections from another page', async () => {
  const path = '/websites?date=30day&testMode=true';
  listApps.mockImplementation(({ page }) => ({
    data: {
      data:
        page === 1 ? [websites[0], { ...websites[0], id: 'other', name: 'Other' }] : [websites[1]],
      count: 3,
      page,
      pageSize: 2,
    },
  }));
  const { user, rerender } = render(<WebsitesPage />, { route: path });
  expect(screen.getByText('Page 1 of 2')).toBeVisible();
  expect(screen.queryByText('Production', { selector: 'summary' })).not.toBeInTheDocument();
  expect(screen.getByText('Experiments', { selector: 'summary' })).toHaveTextContent(
    'Experiments0',
  );
  await user.click(screen.getByRole('button', { name: 'Select apps' }));
  await user.click(screen.getByRole('button', { name: 'Select all visible' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'folder-2');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(getTestRouter().push).toHaveBeenCalledWith(`${path}&page=2`);
  listApps.mockReturnValueOnce({ isPlaceholderData: true });
  setTestUrl(`${path}&page=2`);
  rerender(<WebsitesPage />);
  expect(screen.getByText('Loading apps…')).toBeVisible();
  expect(screen.getByRole('region', { name: 'Apps' })).toHaveFocus();
  rerender(<WebsitesPage />);
  expect(screen.getByRole('region', { name: 'Apps' })).toHaveFocus();
  expect(screen.getByText('0 selected')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Move' })).toBeDisabled();
  expect(screen.getByRole('heading', { name: 'Production' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Beta' })).toHaveAttribute(
    'href',
    `/websites/${websites[1].id}?date=30day&testMode=true`,
  );
});

test('pages filtered team results without mistaking one page for the folder total', async () => {
  const path = '/teams/abc/websites?date=30day&search=a';
  listApps.mockImplementation(({ page }) => ({
    data: { data: [websites[page - 1]], count: 2, page, pageSize: 1 },
  }));
  const { user, rerender } = render(<WebsitesPage />, { route: `${path}&page=2` });
  expect(screen.getByText('2 of 2 apps and websites')).toBeVisible();
  expect(screen.getByText('Production', { selector: 'summary' })).toHaveTextContent(/^Production$/);
  expect(screen.getByRole('link', { name: 'Beta' })).toHaveAttribute(
    'href',
    `/teams/abc/websites/${websites[1].id}?date=30day`,
  );
  await user.click(screen.getByRole('button', { name: 'Previous' }));
  expect(getTestRouter().push).toHaveBeenCalledWith(`${path}&page=1`);
  setTestUrl(`${path}&page=1`);
  rerender(<WebsitesPage />);
  expect(screen.getByRole('article', { name: 'Alpha app' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'New folder' })).not.toBeInTheDocument();
});

test('recovers an expired filtered team page without declaring an empty result', async () => {
  const path = '/teams/abc/websites?date=30day&search=Beta';
  listApps.mockReturnValue({ data: { data: [], count: 1, page: 3, pageSize: 2 } });
  const { user } = render(<WebsitesPage />, { route: `${path}&page=3` });
  expect(listApps).toHaveBeenCalledWith(expect.objectContaining({ page: 3, search: 'beta' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Apps could not be loaded');
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(getTestRouter().replace).toHaveBeenCalledWith(path);
});

test('keeps other apps movable and identifies the failed app when moves overlap', async () => {
  const first = Promise.withResolvers<Array<{ websiteId: string; folderId: string | null }>>();
  moveWebsites.mockReturnValueOnce(first.promise);
  const { user } = render(<WebsitesPage />);
  const alpha = getWebsiteCard('Alpha');

  await user.selectOptions(within(alpha).getByRole('combobox', { name: 'Move Alpha to folder' }), [
    'folder-1',
  ]);

  expect(moveWebsites).toHaveBeenCalledWith([{ websiteId: websites[0].id, folderId: 'folder-1' }]);
  expect(within(alpha).getByText('Moving…')).toBeVisible();
  expect(within(alpha).getByRole('combobox')).toBeDisabled();
  const beta = screen.getByRole('combobox', { name: 'Move Beta to folder' });
  expect(beta).toBeEnabled();
  await user.selectOptions(beta, '');
  expect(moveWebsites).toHaveBeenCalledWith([{ websiteId: websites[1].id, folderId: null }]);
  first.resolve([{ websiteId: websites[0].id, folderId: 'folder-1' }]);
  expect(await screen.findByRole('alert')).toHaveTextContent('1 move failed: Alpha');
  expect(within(alpha).getByRole('combobox')).toBeEnabled();
  expect(screen.queryByText('Service is responding')).not.toBeInTheDocument();
});

test('bulk moves select visible apps and retry only consolidated failures', async () => {
  const { user } = render(<WebsitesPage />);
  await user.click(screen.getByRole('button', { name: 'Select apps' }));
  expect(screen.getByText('0 selected')).toBeVisible();
  expect(screen.getByText('Filtering deselects hidden items.')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Select all visible' }));
  expect(screen.getByText('2 selected')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Deselect all' }));
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(moveWebsites).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Select apps' }));
  await user.click(screen.getByRole('button', { name: 'Select all visible' }));
  const move = screen.getByRole('button', { name: 'Move' });
  expect(move).toBeDisabled();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'folder-2');
  moveWebsites.mockResolvedValueOnce([{ websiteId: websites[1].id, folderId: 'folder-2' }]);
  await user.click(move);
  expect(moveWebsites).toHaveBeenCalledWith(
    websites.map(app => ({ websiteId: app.id, folderId: 'folder-2' })),
  );
  expect(screen.getByRole('alert')).toHaveTextContent('1 move failed: Beta');
  expect(screen.getByText('Moved 1 item to Experiments.')).toBeVisible();
  expect(screen.getByRole('checkbox', { name: 'Select Alpha' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Select Beta' })).toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Retry failed' }));
  expect(moveWebsites).toHaveBeenLastCalledWith([
    { websiteId: websites[1].id, folderId: 'folder-2' },
  ]);
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});

test('undo restores each app to its own folder and failed undo retries only failures', async () => {
  const { user } = render(<WebsitesPage />);
  await user.click(screen.getByRole('button', { name: 'Select apps' }));
  await user.click(screen.getByRole('button', { name: 'Select all visible' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'folder-2');
  await user.click(screen.getByRole('button', { name: 'Move' }));

  expect(await screen.findByText('Moved 2 items to Experiments.')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(moveWebsites).toHaveBeenLastCalledWith([
    { websiteId: websites[0].id, folderId: null },
    { websiteId: websites[1].id, folderId: 'folder-1' },
  ]);
  expect(await screen.findByText('Restored 2 items to their previous folders.')).toBeVisible();

  await user.selectOptions(
    within(getWebsiteCard('Alpha')).getByRole('combobox', {
      name: 'Move Alpha to folder',
    }),
    'folder-2',
  );
  expect(await screen.findByText('Moved 1 item to Experiments.')).toBeVisible();
  moveWebsites.mockResolvedValueOnce([{ websiteId: websites[0].id, folderId: null }]);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('1 move failed: Alpha');
  moveWebsites.mockResolvedValueOnce([]);
  await user.click(screen.getByRole('button', { name: 'Retry failed' }));
  expect(moveWebsites).toHaveBeenLastCalledWith([{ websiteId: websites[0].id, folderId: null }]);
});

test('does not move hidden selections or carry management into a read-only workspace', async () => {
  const { user, rerender } = render(<WebsitesPage />, { route: '/websites' });
  await user.click(screen.getByRole('button', { name: 'Select apps' }));
  for (const checkbox of screen.getAllByRole('checkbox')) await user.click(checkbox);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), '');
  expect(screen.getByRole('button', { name: 'Move' })).toBeEnabled();
  setTestUrl('/websites?search=beta');
  rerender(<WebsitesPage />);
  expect(screen.getByRole('button', { name: 'Move' })).toBeDisabled();
  expect(await screen.findByText('1 selected')).toBeVisible();
  setTestUrl('/websites');
  rerender(<WebsitesPage />);
  expect(screen.getByRole('checkbox', { name: 'Select Alpha' })).not.toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Move' }));
  expect(moveWebsites).toHaveBeenCalledExactlyOnceWith([
    { websiteId: websites[1].id, folderId: null },
  ]);
  await user.click(screen.getByRole('button', { name: 'Select apps' }));
  teamQuery.mockReturnValue({ data: { members: [{ userId: 'user-1', role: 'team-view-only' }] } });
  setTestUrl('/teams/abc/websites');
  rerender(<WebsitesPage />);
  expect(screen.queryByRole('button', { name: 'Select apps' })).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(within(getWebsiteCard('Alpha')).queryByRole('combobox')).not.toBeInTheDocument();
  expect(within(getWebsiteCard('Alpha')).getAllByRole('link')).toHaveLength(1);
  teamQuery.mockReturnValue({ data: { members: [{ userId: 'user-1', role: 'team-member' }] } });
  rerender(<WebsitesPage />);
  expect(screen.getByRole('button', { name: 'Select apps' })).toBeEnabled();
});

test('returns focus to the new folder trigger after Escape and cancel', async () => {
  const { user } = render(<WebsitesPage />);
  const trigger = screen.getByRole('button', { name: 'New folder' });

  await user.click(trigger);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(trigger).toHaveFocus());

  await user.click(trigger);
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(trigger).toHaveFocus());
});

test('folder errors belong to the submitted draft, including after dismissal and late failure', async () => {
  const { user } = render(<WebsitesPage />);
  const trigger = screen.getByRole('button', { name: 'New folder' });
  await user.click(trigger);
  const field = () => screen.getByLabelText('Folder name');
  const error = 'The folder could not be created. Try again.';
  const unavailable = new Error('Unavailable');
  createFolder.mockRejectedValue(unavailable);
  await user.paste('Trial');
  await user.keyboard('{Enter}');
  expect(await screen.findByText(error)).toBeVisible();
  expect(field()).toBeInvalid();
  await user.keyboard('{Escape}');
  await user.click(trigger);
  expect(field()).toHaveValue('Trial');
  expect(field()).toBeValid();
  await user.keyboard('{Enter}');
  expect(await screen.findByText(error)).toBeVisible();
  await user.clear(field());
  await user.paste('New name');
  expect(field()).toBeValid();
  expect(screen.queryByText(error)).not.toBeInTheDocument();
  const pending = Promise.withResolvers();
  createFolder.mockReturnValueOnce(pending.promise);
  await user.keyboard('{Enter}');
  expect(createFolder).toHaveBeenLastCalledWith('New name');
  await user.paste(' 2');
  pending.reject(unavailable);
  await user.tab();
  expect(field()).toHaveValue('New name 2');
  expect(field()).toBeValid();
});

test.each(['', 'Other'])('late folder success clears only the submitted draft: %s', async next => {
  const pending = Promise.withResolvers();
  createFolder.mockReturnValueOnce(pending.promise);
  const { user } = render(<WebsitesPage />);
  const trigger = screen.getByRole('button', { name: 'New folder' });
  await user.click(trigger);
  await user.paste('Trial');
  await user.keyboard('{Enter}{Escape}');
  await user.click(trigger);
  const field = screen.getByLabelText('Folder name');
  if (next) {
    await user.clear(field);
    await user.paste(next);
  }
  pending.resolve({ id: 'trial' });
  await user.tab();
  expect(field).toBeVisible();
  expect(field).toHaveValue(next);
});

test('creates a workspace folder', async () => {
  const { user } = render(<WebsitesPage />);

  await user.click(screen.getByRole('button', { name: 'New folder' }));
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByLabelText('Folder name'), 'Experiments');
  await user.click(within(dialog).getByRole('button', { name: 'Create folder' }));

  expect(createFolder).toHaveBeenCalledWith('Experiments');
});
