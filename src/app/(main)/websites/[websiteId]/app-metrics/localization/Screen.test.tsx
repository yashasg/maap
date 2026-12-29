import type { ReactNode } from 'react';
import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import LocalizationScreen, { LOCALIZATION_METRICS, normalizeValues } from './Screen';

vi.mock('@/components/common/Panel', () => ({
  Panel: ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
      <h3>{title}</h3>
      {children}
    </section>
  ),
}));

vi.mock('@/components/common/LoadingPanel', () => ({
  LoadingPanel: ({
    data,
    renderEmpty,
    children,
  }: {
    data: unknown[];
    renderEmpty: () => ReactNode;
    children: ReactNode;
  }) => (data.length ? children : renderEmpty()),
}));

vi.mock('@/components/charts/PieChart', () => ({
  PieChart: ({ chartData }: { chartData: { labels: string[] } }) => (
    <div>Chart: {chartData.labels.join(', ')}</div>
  ),
}));

vi.mock('@/components/metrics/ListTable', () => ({
  ListTable: ({ data }: { data: { label: string; count: number }[] }) => (
    <ul>
      {data.map(item => (
        <li key={item.label}>{`${item.label}: ${item.count}`}</li>
      ))}
    </ul>
  ),
}));

test('loads four independent localization cards in one scoped request', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json([
      { propertyName: 'TelemetryDeck.UserPreference.language', value: 'fr', total: 3 },
      { propertyName: 'TelemetryDeck.RunContext.language', value: 'en', total: 2 },
      { propertyName: 'TelemetryDeck.UserPreference.region', value: 'CA', total: 2 },
    ]),
  );
  const { queryClient } = render(<LocalizationScreen websiteId="app-1" />, {
    route: '/websites/app-1/app-reports/localization?country=CA&testMode=true&date=7day',
  });
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(fetch).toHaveBeenCalledTimes(1);
  const url = new URL(String(fetch.mock.calls[0][0]), location.origin);
  expect(url.pathname).toBe('/api/websites/app-1/event-data/values');
  const [propertyName, ...others] = LOCALIZATION_METRICS.map(metric => metric.propertyName);
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    country: 'CA',
    tag: 'test',
    propertyName,
    additionalPropertyNames: JSON.stringify(others),
  });
  expect(queryClient.getQueriesData({ queryKey: ['websites:event-data:values'] })).toHaveLength(4);

  expect(await screen.findByText('fr: 3')).toBeInTheDocument();
  expect(screen.getByText('en: 2')).toBeInTheDocument();
  expect(screen.getByText('CA: 2')).toBeInTheDocument();
  expect(screen.getByText('Not reported in this range')).toBeInTheDocument();
  expect(
    screen.getByText(
      'The configured device region reported by the SDK, not an IP-derived location.',
    ),
  ).toBeInTheDocument();
});

test('keeps not-reported values out of totals and labels layout direction', () => {
  expect(
    normalizeValues(
      [
        { value: 'leftToRight', total: 2 },
        { value: null, total: 9 },
        { value: 'rightToLeft', total: 1 },
      ],
      value => ({ leftToRight: 'Left to right', rightToLeft: 'Right to left' })[value] ?? value,
    ),
  ).toEqual([
    { label: 'Left to right', count: 2 },
    { label: 'Right to left', count: 1 },
  ]);
});
