import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { CurrencySelect } from './CurrencySelect';

test('searches currency names and returns the ISO currency ID', async () => {
  const onChange = vi.fn();
  const { user } = render(<CurrencySelect value="USD" onChange={onChange} />);
  const input = screen.getByRole('combobox');

  expect(screen.getByText(/USD/)).toBeVisible();
  await user.click(input);
  await user.type(input, 'euro');
  await user.click(await screen.findByRole('option', { name: /EUR.*Euro/i }));

  expect(onChange).toHaveBeenCalledWith('EUR');
});
