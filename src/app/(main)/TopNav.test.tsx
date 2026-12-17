import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import ar from '../../../public/intl/messages/ar-SA.json';
import de from '../../../public/intl/messages/de-DE.json';
import { TopNav } from './TopNav';

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRenderUrl = vi.fn((path: string) => path);
const mockUpdateParams = vi.fn(
  (_params?: Record<string, string | number | undefined>) => '/websites?search=alpha',
);
const mockUseNavigation = vi.fn();
const mockWebsiteSelectProps = vi.fn();

vi.mock('@/components/hooks', () => ({
  useNavigation: () => mockUseNavigation(),
}));

vi.mock('@/components/input/TeamsButton', () => ({
  TeamsButton: () => <div>TeamsButton</div>,
}));

vi.mock('@/components/input/WebsiteSelect', () => ({
  WebsiteSelect: (props: {
    includeTeams?: boolean;
    onChange: (value: string | number | null) => void;
  }) => {
    mockWebsiteSelectProps(props);
    const { onChange } = props;

    return (
      <>
        <button type="button" onClick={() => onChange(null)}>
          clear website
        </button>
        <button type="button" onClick={() => onChange('website-2')}>
          select website
        </button>
      </>
    );
  },
}));

vi.mock('@/components/input/UserButton', () => ({
  UserButton: () => <button type="button">Account</button>,
}));

vi.mock('@/components/svg', () => ({
  Logo: () => <svg aria-label="logo" />,
}));

vi.mock('@/components/input/LinkSelect', () => ({
  LinkSelect: () => null,
}));

vi.mock('@/components/input/PixelSelect', () => ({
  PixelSelect: () => null,
}));

vi.mock('@/components/input/BoardSelect', () => ({
  BoardSelect: () => null,
}));

beforeEach(() => {
  mockPush.mockReset();
  mockReplace.mockReset();
  mockRenderUrl.mockClear();
  mockUpdateParams.mockClear();
  mockWebsiteSelectProps.mockClear();
  mockUseNavigation.mockReturnValue({
    websiteId: 'website-1',
    linkId: undefined,
    pixelId: undefined,
    boardId: undefined,
    teamId: undefined,
    router: {
      push: mockPush,
      replace: mockReplace,
    },
    query: {},
    updateParams: mockUpdateParams,
    renderUrl: mockRenderUrl,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('does not navigate when the website select emits null', async () => {
  const { user } = render(<TopNav />);

  await user.click(screen.getByRole('button', { name: 'clear website' }));

  expect(mockRenderUrl).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
});

test('navigates when the website select emits a website id', async () => {
  const { user } = render(<TopNav />);

  await user.click(screen.getByRole('button', { name: 'select website' }));

  expect(mockRenderUrl).toHaveBeenCalledWith('/websites/website-2', false);
  expect(mockPush).toHaveBeenCalledWith('/websites/website-2');
});

test('lists websites from all teams when no team is selected', () => {
  render(<TopNav />);

  expect(mockWebsiteSelectProps).toHaveBeenLastCalledWith(
    expect.objectContaining({ teamId: undefined, includeTeams: true }),
  );
});

test('lists only the selected team websites inside a team', () => {
  mockUseNavigation.mockReturnValue({
    ...mockUseNavigation(),
    teamId: 'team-1',
  });

  render(<TopNav />);

  expect(mockWebsiteSelectProps).toHaveBeenLastCalledWith(
    expect.objectContaining({ teamId: 'team-1', includeTeams: false }),
  );
});

test('mounts a single app picker and updates search on the workspace home', async () => {
  const { user } = render(<TopNav workspaceHome />);

  expect(screen.getAllByRole('button', { name: 'select website' })).toHaveLength(1);
  expect(mockWebsiteSelectProps).toHaveBeenLastCalledWith(
    expect.objectContaining({ placeholder: 'Select an app' }),
  );

  await user.type(screen.getByRole('searchbox', { name: 'Search apps' }), 'a');

  expect(mockUpdateParams).toHaveBeenLastCalledWith({ search: 'a', page: undefined });
  expect(mockReplace).toHaveBeenCalledWith('/websites?search=alpha');
});

test.each([
  ['de-DE', de, 'App wählen', 'Apps suchen'],
  ['ar-SA', ar, 'اختر تطبيقًا', 'البحث في التطبيقات'],
] as const)('localizes the %s app picker and search name', (locale, messages, picker, search) => {
  render(<TopNav workspaceHome />, { locale, messages });
  expect(mockWebsiteSelectProps).toHaveBeenLastCalledWith(
    expect.objectContaining({ placeholder: picker }),
  );
  expect(screen.getByRole('searchbox', { name: search })).toHaveAttribute('placeholder', search);
});

test('keeps rapid search input while URL updates settle, then follows history changes', async () => {
  const navigation: ReturnType<typeof mockUseNavigation> & {
    query: Record<string, string>;
  } = {
    ...mockUseNavigation(),
    query: { folder: 'favorites' },
  };
  mockUseNavigation.mockImplementation(() => navigation);
  mockUpdateParams.mockImplementation(({ search }: { search?: string }) => {
    const params = new URLSearchParams({ folder: 'favorites', sort: 'name' });
    if (search) {
      params.set('search', search);
    }
    return `/websites?${params}`;
  });

  const { rerender, user } = render(<TopNav workspaceHome />);
  const search = screen.getByRole('searchbox', { name: 'Search apps' });

  await user.type(search, 'Docs');

  expect(search).toHaveValue('Docs');
  expect(mockUpdateParams.mock.calls.map(([params]) => params.search)).toEqual([
    'D',
    'Do',
    'Doc',
    'Docs',
  ]);
  expect(mockReplace).toHaveBeenLastCalledWith('/websites?folder=favorites&sort=name&search=Docs');

  navigation.query = { folder: 'favorites', search: 'D' };
  rerender(<TopNav workspaceHome />);
  expect(search).toHaveValue('Docs');

  navigation.query = { folder: 'favorites', search: 'Docs' };
  rerender(<TopNav workspaceHome />);
  expect(search).toHaveValue('Docs');

  window.history.replaceState(null, '', '/websites?folder=favorites&search=D');
  window.dispatchEvent(new PopStateEvent('popstate'));
  navigation.query = { folder: 'favorites', search: 'D' };
  rerender(<TopNav workspaceHome />);
  await waitFor(() => expect(search).toHaveValue('D'));

  window.history.replaceState(null, '', '/websites?folder=favorites&search=Docs');
  window.dispatchEvent(new PopStateEvent('popstate'));
  navigation.query = { folder: 'favorites', search: 'Docs' };
  rerender(<TopNav workspaceHome />);
  await waitFor(() => expect(search).toHaveValue('Docs'));

  await user.clear(search);
  expect(search).toHaveValue('');
  expect(mockUpdateParams).toHaveBeenLastCalledWith({ search: undefined, page: undefined });
  expect(mockReplace).toHaveBeenLastCalledWith('/websites?folder=favorites&sort=name');
});

test.each([
  ['MacIntel', '⌘ K'],
  ['Win32', 'Ctrl K'],
])(
  'shows the platform shortcut for %s without changing the server-safe fallback',
  async (platform, hint) => {
    vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue(platform);

    render(<TopNav workspaceHome />);

    await waitFor(() => expect(screen.getByText(hint, { selector: 'kbd' })).toBeInTheDocument());
  },
);
