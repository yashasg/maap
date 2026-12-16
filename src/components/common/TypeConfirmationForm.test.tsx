import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { TypeConfirmationForm } from './TypeConfirmationForm';

test('requires an exact confirmation value before submitting', async () => {
  const onConfirm = vi.fn();
  const { user } = render(<TypeConfirmationForm confirmationValue="RESET" onConfirm={onConfirm} />);
  const input = screen.getByRole('textbox', { name: /^Confirm\b/ });

  await user.type(input, 'reset');
  await user.click(screen.getByRole('button', { name: 'OK' }));

  expect(onConfirm).not.toHaveBeenCalled();
  expect(input).toHaveFocus();
  expect(input).toHaveAttribute('aria-invalid', 'true');

  await user.clear(input);
  await user.type(input, 'RESET');
  await user.click(screen.getByRole('button', { name: 'OK' }));

  expect(onConfirm).toHaveBeenCalledOnce();
});

test('does not render without a confirmation value', () => {
  const { container } = render(<TypeConfirmationForm confirmationValue="" />);
  expect(container.querySelector('form')).toBeNull();
});
