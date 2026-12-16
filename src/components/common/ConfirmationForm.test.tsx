import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ConfirmationForm } from './ConfirmationForm';

test('submits confirmation without letting the cancel button submit', async () => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  const { user } = render(
    <ConfirmationForm message="Delete this item?" onConfirm={onConfirm} onClose={onClose} />,
  );

  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(onConfirm).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'OK' }));
  expect(onConfirm).toHaveBeenCalledOnce();
});

test('announces API errors and blocks actions while submitting', () => {
  render(<ConfirmationForm error="Unable to delete" isLoading />);

  expect(screen.getByRole('alert')).toHaveTextContent('Unable to delete');
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();
});
