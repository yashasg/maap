import { createTheme, ThemeContext } from '@grafana/data';
import { expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { PageviewsChart } from './PageviewsChart';

const state = vi.hoisted(() => ({
  lastChartData: null as any,
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: ({ chartData }: any) => {
    state.lastChartData = chartData;
    return null;
  },
}));

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();
  return {
    ...actual,
    useLocale: () => ({ locale: 'en-US', dateLocale: undefined }),
    useMessages: () => ({
      t: (v: string) => v,
      labels: { visitors: 'Visitors', views: 'Views', previous: 'Previous' },
    }),
  };
});

test('recomputes dataset colors when theme changes without refetching data', () => {
  const current = {
    pageviews: [{ x: '2026-11-20', y: 10 }],
    sessions: [{ x: '2026-11-20', y: 5 }],
  };
  const data = { ...current, compare: current };
  const minDate = new Date('2026-11-20T00:00:00Z');
  const maxDate = new Date('2026-11-21T00:00:00Z');

  const chart = (mode: 'light' | 'dark') => (
    <ThemeContext.Provider value={createTheme({ colors: { mode } })}>
      <PageviewsChart data={data} unit="day" minDate={minDate} maxDate={maxDate} />
    </ThemeContext.Provider>
  );
  const { rerender } = render(chart('light'));
  const light = state.lastChartData.datasets;
  rerender(chart('dark'));
  const dark = state.lastChartData.datasets;
  expect(dark).toHaveLength(4);
  for (const [index, dataset] of dark.entries()) {
    expect(dataset.backgroundColor).toBeTruthy();
    expect(dataset.backgroundColor).not.toBe(light[index].backgroundColor);
    expect(dataset.data).toEqual(light[index].data);
  }
  expect(dark[2].borderDash).not.toEqual(dark[3].borderDash);
});
