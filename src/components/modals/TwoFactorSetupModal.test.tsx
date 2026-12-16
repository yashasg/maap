import { fireEvent } from '@testing-library/react';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { TwoFactorSetupModal } from './TwoFactorSetupModal';

const confirm = vi.fn();
const cancel = vi.fn();

vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: (path: string) => ({
    mutate: path.endsWith('/cancel') ? cancel : vi.fn(),
    mutateAsync: confirm,
  }),
}));

// jsdom does not implement the HTML dialog top layer.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

test('required setup cannot be dismissed and closing the result requires acknowledging backup codes', async () => {
  confirm.mockResolvedValueOnce({ backupCodes: ['example-backup'] });
  const onClose = vi.fn();
  const { user, queryClient } = render(<TwoFactorSetupModal required onClose={onClose} />);
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const requestCancel = () =>
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(requestCancel()).toBe(false);
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  await user.click(screen.getByLabelText('Digit 1'));
  await user.paste('123456');
  expect(await screen.findByText('example-backup')).toBeVisible();
  expect(confirm).toHaveBeenCalledExactlyOnceWith({ token: '123456' });
  expect(requestCancel()).toBe(false);
  const close = screen.getByRole('button', { name: 'Close' });
  expect(close).toBeDisabled();
  expect(onClose).not.toHaveBeenCalled();
  await user.click(screen.getByRole('checkbox'));
  await user.click(close);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['2fa-status'] });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('optional setup cancels the pending enrollment on Escape', () => {
  const onClose = vi.fn();
  render(<TwoFactorSetupModal required={false} onClose={onClose} />);
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(cancel).toHaveBeenCalledExactlyOnceWith({});
  expect(onClose).toHaveBeenCalledTimes(1);
});
