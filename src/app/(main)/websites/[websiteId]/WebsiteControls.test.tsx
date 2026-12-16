import { expect, test, vi } from 'vitest';
import { LinkControls } from '@/app/(main)/links/[linkId]/LinkControls';
import { PixelControls } from '@/app/(main)/pixels/[pixelId]/PixelControls';
import { getMonthDateRangeValue } from '@/lib/date';
import { getTestRouter } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { WebsiteControls } from './WebsiteControls';
import styles from './WebsiteControls.module.css';

const { loadMonth, scope } = vi.hoisted(() => ({
  loadMonth: vi.fn(),
  scope: { pathname: '/share/example/events', allowFilter: true, isDashboard: false },
}));

vi.mock('@/components/hooks/useFilterScope', () => ({ useFilterScope: () => scope }));
vi.mock('@/components/input/MonthSelect', async importOriginal => {
  loadMonth();
  return importOriginal<typeof import('@/components/input/MonthSelect')>();
});
vi.mock('@/components/input/WebsiteFilterButton', () => ({
  WebsiteFilterButton: () => <button type="button">Filter</button>,
  PlatformFilter: () => null,
}));
vi.mock('@/components/input/FilterBar', () => ({ FilterBar: () => null }));
vi.mock('@/components/input/WebsiteDateFilter', () => ({
  WebsiteDateFilter: () => <div>Choose date</div>,
}));

test('loads month controls only on demand and reserves platform space only on filterable dashboards', async () => {
  const { rerender, user } = render(<WebsiteControls websiteId="site" />, {
    route: `/share/example/events?date=${getMonthDateRangeValue(new Date(2026, 3, 1))}&offset=0&testMode=true`,
  });
  const row = () => screen.getByRole('button', { name: 'Filter' }).parentElement;
  expect(row()).not.toHaveClass(styles.dashboard);
  expect(loadMonth).not.toHaveBeenCalled();

  scope.isDashboard = true;
  rerender(<WebsiteControls websiteId="site" />);
  expect(row()).toHaveClass(styles.dashboard);
  scope.allowFilter = false;
  rerender(<WebsiteControls websiteId="site" />);
  expect(screen.getByText('Choose date').parentElement.parentElement.children).toHaveLength(1);
  rerender(<LinkControls linkId="link" />);
  rerender(<PixelControls pixelId="pixel" />);
  expect(loadMonth).not.toHaveBeenCalled();

  rerender(<WebsiteControls websiteId="site" allowDateFilter={false} allowMonthFilter />);
  const month = await screen.findByRole('combobox', { name: 'Month' });
  expect(screen.getByRole('combobox', { name: 'Year' })).toBeInTheDocument();
  await user.click(month);
  await user.click(await screen.findByRole('option', { name: 'June' }));
  const url = new URL(getTestRouter().push.mock.lastCall[0], window.location.origin);
  expect(url.searchParams.get('date')).toBe(getMonthDateRangeValue(new Date(2026, 5, 1)));
  expect(url.searchParams.has('offset')).toBe(false);
  expect(url.searchParams.get('testMode')).toBe('true');
  rerender(<LinkControls linkId="link" allowMonthFilter />);
  expect(screen.getByRole('combobox', { name: 'Month' })).toBeInTheDocument();
  rerender(<PixelControls pixelId="pixel" allowMonthFilter />);
  expect(screen.getByRole('combobox', { name: 'Year' })).toBeInTheDocument();
  expect(loadMonth).toHaveBeenCalledOnce();
});
