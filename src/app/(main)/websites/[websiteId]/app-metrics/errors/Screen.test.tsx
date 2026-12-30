import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { EventPropertySeriesPoint } from '@/lib/types';
import ErrorsScreen, { buildErrorReport } from './Screen';

const get = vi.fn();

vi.mock('@/components/hooks/useApi', () => ({ useApi: () => ({ get, useQuery }) }));
vi.mock('@/components/hooks/useFilterParameters', () => ({
  useFilterParameters: () => ({ tag: 'test', epf0: '1.eq.platform.iOS' }),
}));
vi.mock('@/components/hooks/useDateParameters', () => ({
  useDateParameters: () => ({
    startAt: Date.parse('2026-11-16T00:00:00Z'),
    endAt: Date.parse('2026-11-18T00:00:00Z'),
    unit: 'day',
    timezone: 'UTC',
  }),
}));
vi.mock('@/components/hooks', async () => ({
  ...(await import('@/components/hooks/useDateParameters')),
  ...(await import('@/components/hooks/queries/usePropertySeriesQuery')),
  useLocale: () => ({ locale: 'en-US', dateLocale: undefined }),
  useMessages: () => ({ t: () => 'Error', messages: {} }),
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: ({ chartData }: any) => (
    <div data-testid="history-total">
      {chartData.datasets[0].data.reduce((sum: number, point: { y: number }) => sum + point.y, 0)}
    </div>
  ),
}));

vi.mock('@/components/metrics/ListTable', () => ({
  ListTable: ({ data }: any) => (
    <div data-testid="frequency-total">
      {data.reduce((sum: number, row: { count: number }) => sum + row.count, 0)}
    </div>
  ),
}));

const rows: EventPropertySeriesPoint[] = [
  { category: 'overall', x: 'Import.decode', t: '2026-11-16T00:00:00Z', y: 2 },
  { category: 'overall', x: 'Import.decode', t: '2026-11-17T00:00:00Z', y: 1 },
  { category: 'overall', x: 'Form.invalid', t: '2026-11-17T00:00:00Z', y: 2 },
  { category: 'overall', x: 'State.invalid', t: '2026-11-17T00:00:00Z', y: 1 },
  { category: 'overall', x: 'Legacy.uncategorized', t: '2026-11-17T00:00:00Z', y: 1 },
  { category: 'thrown-exception', x: 'Import.decode', t: '2026-11-16T00:00:00Z', y: 2 },
  { category: 'thrown-exception', x: 'Import.decode', t: '2026-11-17T00:00:00Z', y: 1 },
  { category: 'user-input', x: 'Form.invalid', t: '2026-11-17T00:00:00Z', y: 2 },
  { category: 'app-state', x: 'State.invalid', t: '2026-11-17T00:00:00Z', y: 1 },
];

test('reconciles frequency and history totals from the same complete aggregate', () => {
  const report = buildErrorReport(rows);

  expect(report.total).toBe(7);
  expect(report.frequency).toEqual([
    { label: 'Import.decode', count: 3, percent: (3 / 7) * 100 },
    { label: 'Form.invalid', count: 2, percent: (2 / 7) * 100 },
    { label: 'Legacy.uncategorized', count: 1, percent: (1 / 7) * 100 },
    { label: 'State.invalid', count: 1, percent: (1 / 7) * 100 },
  ]);
  expect(report.history.reduce((sum, point) => sum + point.y, 0)).toBe(report.total);
});

test('loads and refreshes all four reports with one scoped request apiece', async () => {
  get
    .mockResolvedValueOnce(rows)
    .mockResolvedValueOnce(rows.filter(row => row.category === 'overall'))
    .mockRejectedValueOnce(new Error('Unavailable'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ErrorsScreen websiteId="website-1" />
    </QueryClientProvider>,
  );

  expect(screen.getAllByRole('status', { name: 'Loading' })).toHaveLength(8);
  expect(await screen.findAllByText('7 occurrences')).toHaveLength(2);
  expect(get).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledWith('/websites/website-1/event-data-pivot/property-series', {
    eventName: 'TelemetryDeck.Error.occurred',
    propertyName: 'TelemetryDeck.Error.id',
    errorCategories: true,
    startAt: Date.parse('2026-11-16T00:00:00Z'),
    endAt: Date.parse('2026-11-18T00:00:00Z'),
    unit: 'day',
    timezone: 'UTC',
    tag: 'test',
    epf0: '1.eq.platform.iOS',
  });
  expect(screen.getAllByText('3 occurrences')).toHaveLength(2);
  expect(screen.getAllByText('2 occurrences')).toHaveLength(2);
  expect(screen.getAllByText('1 occurrence')).toHaveLength(2);
  expect(screen.getByText(/Browser JavaScript issue reports are not included/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findAllByText(/with a stored error ID were reported/)).toHaveLength(6);
  expect(screen.getAllByText('7 occurrences')).toHaveLength(2);
  expect(get).toHaveBeenCalledTimes(2);

  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findAllByRole('alert')).toHaveLength(8);
  expect(get).toHaveBeenCalledTimes(3);
});
