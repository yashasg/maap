import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@/test/render';
import { MetricsExpandedTable } from './MetricsExpandedTable';

const query = vi.fn();

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWebsiteExpandedMetricsQuery: (id, params) => {
    query(id, params);
    return {
      data: Array.from({ length: 21 }, (_, i) => ({
        name: `/page-${i}`,
        visitors: 9,
        visits: 10,
        pageviews: 12,
        bounces: 6,
        totaltime: 650,
      })),
    };
  },
}));

test('resets paging after a debounced search and keeps session-only metrics out of path results', async () => {
  const { user, rerender } = render(
    <MetricsExpandedTable websiteId="site" type="path" title="Path" />,
  );
  const table = screen.getByRole('table', { name: 'Path' });
  expect(within(table).getAllByRole('row')).toHaveLength(21);
  expect(within(table).queryByText('Bounce rate')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(within(table).getAllByRole('row')).toHaveLength(2);
  expect(within(table).getByText('/page-20')).toBeVisible();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'checkout' } });
  expect(query).toHaveBeenLastCalledWith('site', { type: 'path', search: '' });
  await waitFor(() =>
    expect(query).toHaveBeenLastCalledWith('site', { type: 'path', search: 'checkout' }),
  );
  expect(await within(table).findByText('/page-0')).toBeVisible();

  rerender(<MetricsExpandedTable websiteId="site" type="screen" title="Screen" />);
  expect(within(table).getByText('Bounce rate')).toBeVisible();
  const first = within(table).getAllByRole('row')[1];
  expect(first).toHaveTextContent('60%');
  expect(first).toHaveTextContent('1m 5s');
});
