import { beforeEach, expect, test } from 'vitest';
import { getTestRouter, resetTestNavigation } from '@/test/navigation';
import { render, screen } from '@/test/render';
import ar from '../../../public/intl/messages/ar-SA.json';
import de from '../../../public/intl/messages/de-DE.json';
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

test.each([
  ['de-DE', de, 'Vorheriger Zeitraum', 'Nächster Zeitraum', 'Mehr Zeiträume', 'Letzte 7 Tage'],
  ['ar-SA', ar, 'الفترة السابقة', 'الفترة التالية', 'فترات أكثر', 'آخر ٧ أيام'],
] as const)(
  'localizes %s period controls without changing preset values',
  async (locale, messages, previous, next, more, week) => {
    const { user } = render(<WebsiteDateFilter />, {
      route: '/websites/example?date=7day&testMode=true',
      locale,
      messages,
    });
    const { label } = messages;
    expect(screen.getByRole('button', { name: next })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: previous }));
    expect(getTestRouter().push).toHaveBeenLastCalledWith(
      '/websites/example?date=7day&testMode=true&offset=-1',
    );
    const select = screen.getByRole('combobox', { name: label['select-date'] });
    expect(select).toHaveDisplayValue(week);
    await user.click(screen.getByRole('button', { name: more }));
    expect(screen.getByRole('button', { name: label['fewer-ranges'] })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('group', { name: label['advanced-ranges'] })).toBeInTheDocument();
    await user.selectOptions(select, 'custom');
    expect(await screen.findByLabelText(label['start-date'])).toBeVisible();
    expect(screen.getByLabelText(label['end-date'])).toBeVisible();
  },
);
