import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { MonthSelect } from './MonthSelect';

test('changes month and year while preserving the other date fields', async () => {
  const onChange = vi.fn();
  const { user } = render(<MonthSelect date={new Date(2026, 3, 15, 12, 30)} onChange={onChange} />);
  const [month, year] = screen.getAllByRole('combobox');

  await user.click(month);
  await user.click(await screen.findByRole('option', { name: 'June' }));
  expect(onChange.mock.lastCall[0]).toEqual(new Date(2026, 5, 15, 12, 30));

  await user.click(year);
  await user.click(await screen.findByRole('option', { name: '2025' }));
  expect(onChange.mock.lastCall[0]).toEqual(new Date(2025, 3, 15, 12, 30));
});
