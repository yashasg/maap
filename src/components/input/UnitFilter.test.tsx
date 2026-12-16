import { beforeEach, expect, test } from 'vitest';
import { getTestRouter, resetTestNavigation } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { UnitFilter } from './UnitFilter';

beforeEach(() => {
  resetTestNavigation();
});

test('writes the selected aggregation unit to the URL', async () => {
  const { user } = render(<UnitFilter />, {
    route: '/websites/example?date=7day',
  });

  await user.selectOptions(screen.getByRole('combobox', { name: 'Time unit' }), 'hour');

  expect(getTestRouter().push).toHaveBeenLastCalledWith('/websites/example?date=7day&unit=hour');
});
