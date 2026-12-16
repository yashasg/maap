import { expect, test } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { ChangeLabel } from './ChangeLabel';
import { ListTable, ListTableSkeleton } from './ListTable';
import { MetricCard } from './MetricCard';

test('neutral changes stay neutral and reverse colors do not reverse the direction', () => {
  const { rerender } = render(<ChangeLabel value={0} reverseColors data-test="change" />);
  const change = screen.getByTestId('change');
  expect(change.querySelector('svg')).toBeNull();
  expect(change.style.background).toBe('var(--gf-background-secondary)');
  rerender(<ChangeLabel value={-5} reverseColors data-test="change" />);
  expect(change.querySelector('svg')).toHaveStyle({ transform: 'rotate(90deg)' });
  expect(change.style.background).toBe('var(--gf-success-transparent)');
});

test('replaces one accessible loading status with formatted counts and no percentage column', () => {
  const { rerender } = render(
    <ListTableSkeleton title="Screens" itemCount={2} showPercentage={false} />,
  );
  expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
  rerender(
    <ListTable
      title="Screens"
      data={[{ label: 'Home', count: 7, percent: 100 }]}
      showPercentage={false}
      formatCount={n => `${n} sessions`}
      animate={false}
    />,
  );
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByText('7 sessions')).toBeVisible();
  expect(screen.queryByText('100%')).toBeNull();
});

test('renders real numbers on mount and remount, then animates subsequent updates', async () => {
  const data = [{ label: 'Checkout', count: 80, percent: 40 }];
  const { rerender } = render(<ListTable data={data} />);
  expect(screen.getByTitle('80')).toHaveTextContent('80');
  expect(screen.getByText('40%')).toBeVisible();

  rerender(<ListTable data={[{ ...data[0], count: 120, percent: 60 }]} />);
  // Existing rows update from their previous value, never from zero.
  expect(Number(screen.getByTitle('120').textContent)).toBeGreaterThanOrEqual(80);
  await waitFor(() => expect(screen.getByTitle('120')).toHaveTextContent('120'));
  await waitFor(() => expect(screen.getByText('60%')).toBeVisible());

  rerender(<ListTable key="remount" data={data} />);
  expect(screen.getByTitle('80')).toHaveTextContent('80');
  expect(screen.getByText('40%')).toBeVisible();
});

test('overview metric cards also start at their actual values and change percentages', () => {
  const { rerender } = render(<MetricCard value={80} change={40} showChange />);
  expect(screen.getByTitle('80')).toHaveTextContent('80');
  expect(screen.getByText('100%')).toBeVisible();
  rerender(<MetricCard key="remount" value={80} change={40} showChange />);
  expect(screen.getByTitle('80')).toHaveTextContent('80');
  expect(screen.getByText('100%')).toBeVisible();
});
