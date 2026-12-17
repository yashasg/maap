import { render as renderRoot } from '@testing-library/react';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { afterEach, expect, test, vi } from 'vitest';
import { useApp } from '@/store/app';
import { render, screen, userEvent } from '@/test/render';
import configure from '../../../next.config';
import { TeamsButton } from './TeamsButton';
import { UserButton } from './UserButton';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/components/hooks', () => ({
  useConfig: () => ({ cloudMode: false }),
  useLocale: () => ({ locale: 'en-US', saveLocale: vi.fn() }),
  useLoginQuery: () => ({ user: { username: 'admin', isAdmin: false } }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      admin: 'Admin',
      back: 'Back',
      documentation: 'Documentation',
      language: 'Language',
      logout: 'Logout',
      myAccount: 'My account',
      profile: 'Profile',
      settings: 'Settings',
      support: 'Support',
      teams: 'Teams',
      teamSettings: 'Team settings',
      theme: 'Theme',
    },
  }),
  useMobile: () => ({ isMobile: false, breakpoint: 'base' }),
  useNavigation: () => ({ router: { push: vi.fn() } }),
}));

test('opens the full-width account menu and language submenu without fetching icons', async () => {
  const { env } = configure(PHASE_PRODUCTION_BUILD);
  vi.stubEnv('grafanaSubmenuIcon', env?.grafanaSubmenuIcon);
  const { GrafanaTheme } = await import('@/app/GrafanaTheme');
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
  const user = userEvent.setup();
  renderRoot(
    <GrafanaTheme>
      <UserButton />
    </GrafanaTheme>,
  );
  const button = screen.getByRole('button', { name: 'Profile: admin' });

  expect(button).toHaveStyle({ width: '100%' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
  for (const name of ['Language', 'Theme']) {
    expect(screen.getByRole('menuitem', { name }).querySelector('svg path')).toBeVisible();
  }
  await user.keyboard('{ArrowDown}{ArrowRight}');
  expect(screen.getAllByRole('menuitemradio')[0]).toHaveFocus();
  await user.keyboard('{ArrowLeft}');
  expect(screen.getByRole('menuitem', { name: 'Language' })).toHaveFocus();
  expect(fetch).not.toHaveBeenCalled();
});

test('distinguishes the collapsed workspace and profile menus for the same user', async () => {
  const { user } = render(
    <>
      <TeamsButton compact collapseOnPhone />
      <UserButton showText={false} />
    </>,
  );
  const teams = screen.getByRole('button', { name: 'Teams: admin' });
  expect(teams).not.toHaveTextContent('admin');
  await user.click(teams);
  expect(screen.getByRole('menuitemradio', { name: 'admin' })).toBeInTheDocument();
  await user.keyboard('{Escape}');
  const button = screen.getByRole('button', { name: 'Profile: admin' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
});

test('closes the menu after selecting settings', async () => {
  const { user } = render(<UserButton />);
  const button = screen.getByRole('button', { name: 'Profile: admin' });

  button.focus();
  await user.keyboard('{Enter}');
  await user.click(screen.getByRole('menuitem', { name: 'Settings' }));

  expect(screen.queryByRole('menuitem', { name: 'Settings' })).not.toBeInTheDocument();
});

afterEach(() => {
  vi.unstubAllEnvs();
  useApp.setState({ theme: 'light' });
  localStorage.removeItem('theme');
  localStorage.removeItem('umami.theme');
  document.documentElement.classList.remove('dark');
  delete document.documentElement.dataset.theme;
});

test('keeps admin actions hidden and applies a keyboard-selected theme before closing', async () => {
  const onClose = vi.fn();
  const { user } = render(<UserButton onClose={onClose} />);
  await user.click(screen.getByRole('button', { name: 'Profile: admin' }));
  expect(screen.queryByRole('menuitem', { name: 'Admin' })).toBeNull();
  await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
  expect(screen.getByRole('menuitemradio', { name: 'Light' })).toHaveFocus();
  await user.keyboard('{ArrowDown}{Enter}');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menu')).toBeNull();
});

test('pressing the parent menu entry keeps choices open until a theme is selected', async () => {
  const { user } = render(<UserButton />);
  await user.click(screen.getByRole('button', { name: 'Profile: admin' }));
  await user.click(screen.getByRole('menuitem', { name: 'Theme' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
  expect(localStorage.getItem('theme')).toBe('dark');
  expect(screen.queryByRole('menu')).toBeNull();
});
