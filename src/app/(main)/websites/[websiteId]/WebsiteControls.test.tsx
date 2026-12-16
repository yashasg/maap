import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { WebsiteControls } from './WebsiteControls';
import styles from './WebsiteControls.module.css';

const { loadMonth, scope } = vi.hoisted(() => ({
  loadMonth: vi.fn(),
  scope: { pathname: '/share/example/events', allowFilter: true, isDashboard: false },
}));

vi.mock('@/components/hooks/useFilterScope', () => ({ useFilterScope: () => scope }));
vi.mock('@/components/input/MonthFilter', () => {
  loadMonth();
  return { MonthFilter: () => <div>Choose month</div> };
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
  const controls = <WebsiteControls websiteId="site" />;
  const { rerender } = render(controls);
  const row = () => screen.getByRole('button', { name: 'Filter' }).parentElement;
  expect(row()).not.toHaveClass(styles.dashboard);
  expect(loadMonth).not.toHaveBeenCalled();

  scope.isDashboard = true;
  rerender(<WebsiteControls websiteId="site" />);
  expect(row()).toHaveClass(styles.dashboard);
  scope.allowFilter = false;
  rerender(<WebsiteControls websiteId="site" />);
  expect(screen.getByText('Choose date').parentElement.parentElement.children).toHaveLength(1);
  expect(loadMonth).not.toHaveBeenCalled();

  rerender(<WebsiteControls websiteId="site" allowDateFilter={false} allowMonthFilter />);
  expect(await screen.findByText('Choose month')).toBeVisible();
  expect(loadMonth).toHaveBeenCalledOnce();
});
