import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { DateFilter } from './DateFilter';

test('groups presets under Recent, Calendar, and Advanced and progressively discloses extended ranges', async () => {
  const onChange = vi.fn();
  const { user } = render(<DateFilter value="7day" onChange={onChange} showAllTime />);

  await user.click(screen.getByRole('combobox'));

  expect(await screen.findByRole('option', { name: 'Last 7 days' })).toBeVisible();
  expect(screen.getByText('Recent')).toBeVisible();
  expect(screen.getByText('Calendar')).toBeVisible();
  expect(screen.getByText('Advanced')).toBeVisible();
  expect(screen.getByRole('option', { name: 'This month' })).toBeVisible();
  expect(screen.getByRole('option', { name: 'Custom range' })).toBeVisible();
  expect(screen.queryByRole('option', { name: 'Last 6 months' })).not.toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'All time' })).not.toBeInTheDocument();

  const moreButton = screen.getByRole('button', { name: 'More ranges' });
  expect(moreButton).toHaveAttribute('aria-expanded', 'false');
  await user.click(moreButton);

  expect(screen.getByRole('button', { name: 'Fewer ranges' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(screen.getByRole('option', { name: 'Last 6 months' })).toBeVisible();
  expect(screen.getByRole('option', { name: 'Last 12 months' })).toBeVisible();
  await user.click(screen.getByRole('option', { name: 'All time' }));
  expect(onChange).toHaveBeenCalledWith('all');
});

test('auto-expands extended ranges when an extended preset is already selected', async () => {
  const { user } = render(<DateFilter value="6month" onChange={vi.fn()} showAllTime />);

  const trigger = screen.getByRole('combobox');
  expect(trigger).toHaveTextContent('Last 6 months');

  await user.click(trigger);
  expect(await screen.findByRole('option', { name: 'Last 6 months' })).toBeVisible();
  expect(screen.getByRole('option', { name: 'Last 12 months' })).toBeVisible();
  expect(screen.getByRole('option', { name: 'All time' })).toBeVisible();
});

test('opens the custom date picker dialog when Custom range is chosen', async () => {
  const { user } = render(<DateFilter value="7day" onChange={vi.fn()} />);

  await user.click(screen.getByRole('combobox'));
  await user.click(await screen.findByRole('option', { name: 'Custom range' }));

  expect(await screen.findByRole('dialog')).toBeVisible();
});
