import { expect, test, vi } from 'vitest';
import { GrafanaTheme } from '@/app/GrafanaTheme';
import { getTestRouter } from '@/test/navigation';
import { render, screen, within } from '@/test/render';
import { UserDeleteButton } from './UserDeleteButton';
import { UsersTable } from './UsersTable';

const remove = vi.fn();
vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useLoginQuery: () => ({ user: { id: 'me' } }),
  useDeleteQuery: (path: string) => ({ mutate: () => remove(path) }),
}));

test('opens one confirmation for the chosen user, and keeps direct self-delete disabled', async () => {
  const { user } = render(
    <GrafanaTheme>
      <UserDeleteButton userId="me" username="Me" />
      <UsersTable
        data={[
          {
            id: 'abc',
            username: 'Reviewer',
            role: 'user',
            createdAt: '2026-01-01',
            _count: { websites: 0 },
          },
        ]}
      />
    </GrafanaTheme>,
  );
  expect(screen.getByTestId('button-delete')).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(screen.getByTestId('link-button-edit'));
  expect(getTestRouter().push).toHaveBeenCalledWith('/admin/users/abc');
  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(screen.getByTestId('link-button-delete'));
  const dialog = screen.getByRole('dialog', { name: 'Delete user' });
  expect(dialog).toHaveTextContent('Reviewer');
  expect(remove).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  expect(remove).toHaveBeenCalledExactlyOnceWith('/users/abc');
});
