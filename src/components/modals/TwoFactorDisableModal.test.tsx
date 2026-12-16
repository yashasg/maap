import { fireEvent } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { TwoFactorDisableModal } from './TwoFactorDisableModal';

const mocks = vi.hoisted(() => ({
  disable: vi.fn(),
  reset: vi.fn(),
  state: { isPending: false },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useUpdateQuery: () => ({
    mutate: mocks.disable,
    error: null,
    isPending: mocks.state.isPending,
    reset: mocks.reset,
  }),
}));

beforeEach(() => {
  mocks.disable.mockReset().mockResolvedValue({});
  mocks.reset.mockReset();
  mocks.state.isPending = false;
});

test('submits the password and complete verification code to the disable endpoint', async () => {
  const onSuccess = vi.fn();
  const { user } = render(<TwoFactorDisableModal onClose={vi.fn()} onSuccess={onSuccess} />);
  const password = screen.getByLabelText('Password');

  expect(password).toHaveFocus();
  await user.type(password, 'secret');
  fireEvent.change(screen.getByLabelText('Digit 1'), { target: { value: '123456' } });
  await user.click(screen.getByRole('button', { name: 'Disable 2FA' }));

  expect(mocks.disable).toHaveBeenCalledWith(
    { password: 'secret', token: '123456' },
    { onSuccess },
  );
});

test('routes dialog cancellation through onClose', () => {
  const onClose = vi.fn();
  render(<TwoFactorDisableModal onClose={onClose} onSuccess={vi.fn()} />);

  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(onClose).toHaveBeenCalledOnce();
});

test('prevents cancellation while the disable request is pending', () => {
  mocks.state.isPending = true;
  const onClose = vi.fn();
  render(<TwoFactorDisableModal onClose={onClose} onSuccess={vi.fn()} />);

  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(onClose).not.toHaveBeenCalled();
});
