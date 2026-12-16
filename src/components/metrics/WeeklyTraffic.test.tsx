import { render, screen, within } from '@testing-library/react';
import { enGB } from 'date-fns/locale';
import { expect, test, vi } from 'vitest';
import { WeeklyTraffic } from './WeeklyTraffic';

vi.mock('@/components/hooks', () => ({
  useLocale: () => ({ dateLocale: enGB, timeFormat: '24h' }),
  useMessages: () => ({ labels: { visitors: 'Visitors' }, t: (key: string) => key }),
  useWeeklyTrafficQuery: () => ({ data: [[3], [7], [0], [0], [0], [0], [0]] }),
}));

test('rotates day labels and their counts together for a Monday-first locale', () => {
  render(<WeeklyTraffic websiteId="site" />);
  const [header, midnight] = screen.getAllByRole('row');
  const days = within(header).getAllByRole('columnheader');
  expect(days[1]).toHaveTextContent('Mon');
  expect(days.at(-1)).toHaveTextContent('Sun');
  const cells = within(midnight).getAllByRole('cell');
  expect(within(cells[0]).getByRole('img', { name: 'Visitors: 7' })).toBeVisible();
  expect(within(cells[6]).getByRole('img', { name: 'Visitors: 3' })).toBeVisible();
});
