import { expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen, within } from '@/test/render';
import { UserEditForm } from './[userId]/UserEditForm';
import { UserAddForm } from './UserAddForm';
import { UserDeleteButton } from './UserDeleteButton';
import { UsersTable } from './UsersTable';

const remove = vi.fn();
const update = vi.fn();
vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useLoginQuery: () => ({ user: { id: 'me' } }),
  useUser: () => ({ id: 'me', username: 'Reviewer', role: 'admin' }),
  useUpdateQuery: () => ({ mutate: update }),
  useDeleteQuery: (path: string) => ({ mutate: () => remove(path) }),
}));

test('opens one confirmation for the chosen user, and keeps direct self-delete disabled', async () => {
  const { user } = render(
    <>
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
    </>,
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

test('does not submit a role or blank password when editing the signed-in user', async () => {
  const { user } = render(<UserEditForm userId="me" />);
  expect(screen.queryByRole('combobox', { name: 'Role' })).not.toBeInTheDocument();
  await user.click(screen.getByTestId('button-submit'));
  expect(update).toHaveBeenCalledWith({ username: 'Reviewer' }, expect.any(Object));
});

test('requires a role and submits the selected wire value on creation', async () => {
  update.mockClear();
  const { user } = render(<UserAddForm onSave={vi.fn()} onClose={vi.fn()} />);
  await user.type(screen.getByTestId('input-username'), 'Reader');
  await user.type(screen.getByTestId('input-password'), 'example123');
  await user.click(screen.getByTestId('button-submit'));
  expect(update).not.toHaveBeenCalled();
  const role = screen.getByRole('combobox', { name: 'Role' });
  expect(role).toHaveAccessibleDescription('Required');
  await user.click(role);
  await user.keyboard('{Home}{Enter}');
  await user.click(screen.getByTestId('button-submit'));
  expect(update).toHaveBeenCalledWith(
    { username: 'Reader', password: 'example123', role: 'view-only' },
    expect.any(Object),
  );
});
