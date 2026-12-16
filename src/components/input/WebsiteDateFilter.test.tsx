import { beforeEach, expect, test } from 'vitest';
import { getTestRouter, resetTestNavigation } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { WebsiteDateFilter } from './WebsiteDateFilter';

beforeEach(() => {
  resetTestNavigation();
});

test('updates the comparison query without changing the selected date range', async () => {
  const { user } = render(<WebsiteDateFilter allowCompare />, {
    route: '/websites/example?date=7day',
  });

  await user.selectOptions(screen.getByRole('combobox', { name: 'Compare' }), 'yoy');

  expect(getTestRouter().push).toHaveBeenLastCalledWith('/websites/example?date=7day&compare=yoy');
});
