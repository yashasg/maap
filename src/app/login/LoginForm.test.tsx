import { expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen, within } from '@/test/render';
import { LoginForm } from './LoginForm';

const mutate = vi.fn();
vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: () => ({ mutate }),
}));

test('associates validation with both fields and routes a challenge without completing login', async () => {
  const { user } = render(<LoginForm />);
  const username = within(screen.getByTestId('input-username')).getByLabelText('Username');
  const password = within(screen.getByTestId('input-password')).getByLabelText('Password');
  await user.click(screen.getByTestId('button-submit'));
  expect(username).toHaveAccessibleDescription('Required');
  expect(password).toHaveAccessibleDescription('Required');
  expect(mutate).not.toHaveBeenCalled();
  await user.type(username, 'reader');
  await user.type(password, 'example');
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  mutate.mockImplementationOnce((_, { onSuccess }) =>
    onSuccess({ requiresTwoFactor: true, partialToken: 'challenge' }),
  );
  await user.click(screen.getByTestId('button-submit'));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(
    { username: 'reader', password: 'example' },
    expect.any(Object),
  );
  expect(getTestRouter().push).toHaveBeenCalledExactlyOnceWith('/login/two-factor');
  expect(sessionStorage.getItem('umami.partial-token')).toBe('challenge');
  sessionStorage.removeItem('umami.partial-token');
});
