import { afterEach, expect, test, vi } from 'vitest';
import { useApp } from '@/store/app';
import { render, screen } from '@/test/render';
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
      settings: 'Settings',
      support: 'Support',
      theme: 'Theme',
    },
  }),
  useMobile: () => ({ isMobile: false }),
}));

test('renders the expanded sidebar control at full width and opens its menu', async () => {
  const { user } = render(<UserButton />);
  const button = screen.getByRole('button', { name: 'admin' });

  expect(button).toHaveStyle({ width: '100%' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
});

test('keeps the collapsed sidebar control accessible and interactive', async () => {
  const { user } = render(<UserButton showText={false} />);
  const button = screen.getByRole('button', { name: 'admin' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
});

test('closes the menu after selecting settings', async () => {
  const { user } = render(<UserButton />);
  const button = screen.getByRole('button', { name: 'admin' });

  button.focus();
  await user.keyboard('{Enter}');
  await user.click(screen.getByRole('menuitem', { name: 'Settings' }));

  expect(screen.queryByRole('menuitem', { name: 'Settings' })).not.toBeInTheDocument();
});

afterEach(() => {
  useApp.setState({ theme: 'light' });
  localStorage.removeItem('theme');
  localStorage.removeItem('umami.theme');
  document.documentElement.classList.remove('dark');
  delete document.documentElement.dataset.theme;
});

test('keeps admin actions hidden and applies a keyboard-selected theme before closing', async () => {
  const onClose = vi.fn();
  const { user } = render(<UserButton onClose={onClose} />);
  await user.click(screen.getByRole('button', { name: 'admin' }));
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
  await user.click(screen.getByRole('button', { name: 'admin' }));
  await user.click(screen.getByRole('menuitem', { name: 'Theme' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
  expect(localStorage.getItem('theme')).toBe('dark');
  expect(screen.queryByRole('menu')).toBeNull();
});
