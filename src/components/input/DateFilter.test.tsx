import { createRef } from 'react';
import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import de from '../../../public/intl/messages/de-DE.json';
import { DateFilter } from './DateFilter';

test('lets the disclosure wrap around an intrinsically sized translated preset', async () => {
  const { user } = render(<DateFilter value="24hour" />, { locale: 'de-DE', messages: de });
  const select = screen.getByRole('combobox');
  const more = screen.getByRole('button', { name: 'Mehr Zeiträume' });

  expect(select.parentElement).toHaveStyle({ flexWrap: 'wrap' });
  expect(select).toHaveStyle({ width: 'auto', maxWidth: '100%' });
  await user.click(more);
  expect(select).toHaveDisplayValue('Letzte 24 Stunden');
  expect(more).toHaveAccessibleName('Weniger Zeiträume');
});

test('groups presets and progressively discloses extended ranges', async () => {
  const onChange = vi.fn();
  const { user } = render(<DateFilter value="7day" onChange={onChange} showAllTime />);
  const trigger = screen.getByRole('combobox');

  expect(screen.getByRole('group', { name: 'Recent' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Calendar' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Advanced' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Last 6 months' })).not.toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'All time' })).not.toBeInTheDocument();

  await user.selectOptions(trigger, '0month');
  expect(onChange).toHaveBeenLastCalledWith('0month');

  await user.click(screen.getByRole('button', { name: 'More ranges' }));
  expect(screen.getByRole('button', { name: 'Fewer ranges' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(screen.getByRole('option', { name: 'Last 6 months' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Last 12 months' })).toBeInTheDocument();

  await user.selectOptions(trigger, 'all');
  expect(onChange).toHaveBeenLastCalledWith('all');
});

test('auto-expands extended ranges when an extended preset is already selected', async () => {
  const onChange = vi.fn();
  const { user } = render(<DateFilter value="6month" onChange={onChange} showAllTime />);
  const trigger = screen.getByRole('combobox');

  expect(trigger).toHaveValue('6month');
  expect(screen.getByRole('option', { name: 'Last 12 months' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'All time' })).toBeInTheDocument();

  await user.selectOptions(trigger, '12month');
  expect(onChange).toHaveBeenCalledWith('12month');
});

test('opens the custom date picker dialog when Custom range is chosen', async () => {
  const { user } = render(<DateFilter value="7day" onChange={vi.fn()} />);
  const trigger = screen.getByRole('combobox');

  await user.selectOptions(trigger, 'custom');
  expect(await screen.findByRole('dialog')).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

test('forwards form attributes and constrains rendered date labels', () => {
  const ref = createRef<HTMLSelectElement>();
  const value = `range:${new Date(2026, 0, 1).getTime()}:${new Date(2026, 0, 31).getTime()}`;

  render(
    <DateFilter
      ref={ref}
      name="date"
      value={value}
      renderDate
      buttonProps={{ style: { width: 160 } }}
    />,
  );

  expect(ref.current).toBe(screen.getByRole('combobox'));
  expect(ref.current).toHaveAttribute('name', 'date');
  expect(ref.current).toHaveStyle({
    maxWidth: '100%',
    minWidth: '0',
    textOverflow: 'ellipsis',
  });
});
