import { expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { ProfileButton } from './ProfileButton';

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useLoginQuery: () => ({ user: { username: 'Reader', isAdmin: false } }),
}));

test('keeps admin actions out of the reader menu and routes logout from the existing trigger', async () => {
  const { user } = render(<ProfileButton />);
  await user.click(screen.getByTestId('button-profile'));
  expect(screen.queryByRole('menuitem', { name: 'Admin' })).toBeNull();
  await user.click(screen.getByRole('menuitem', { name: 'Logout' }));
  expect(getTestRouter().push).toHaveBeenCalledWith('/logout');
});
