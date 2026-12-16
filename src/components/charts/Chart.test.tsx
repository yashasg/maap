import { _adapters } from 'chart.js';
import { beforeEach, expect, test, vi } from 'vitest';
import { Legend } from '@/components/metrics/Legend';
import { render, screen } from '@/test/render';
import { Chart } from './Chart';
import { PieChart } from './PieChart';

const chartSpies = vi.hoisted(() => ({
  construct: vi.fn(),
  update: vi.fn(),
  destroy: vi.fn(),
}));

vi.mock('chart.js/auto', () => {
  class MockChart {
    static defaults = { font: { family: '' } };
    canvas: HTMLCanvasElement;
    data: any;
    options: any;
    legend = { legendItems: [] };
    constructor(canvas: HTMLCanvasElement, config: any) {
      this.canvas = canvas;
      this.data = config.data;
      this.options = config.options;
      chartSpies.construct(config);
    }
    update = chartSpies.update;
    destroy = chartSpies.destroy;
  }

  return { default: MockChart };
});

beforeEach(() => {
  chartSpies.construct.mockClear();
  chartSpies.update.mockClear();
  chartSpies.destroy.mockClear();
});

test('time axes parse and advance calendar dates without the application providers', () => {
  const axis = new _adapters._date();
  const start = axis.parse('2024-02-28');
  expect(axis.format(axis.add(start, 1, 'day'), 'yyyy-MM-dd')).toBe('2024-02-29');
});

test('legend exposes series visibility and forwards the original item on keyboard activation', async () => {
  const item = { text: 'Views', fillStyle: '#111', hidden: true, datasetIndex: 1 };
  const onClick = vi.fn();
  const { user } = render(<Legend items={[item]} onClick={onClick} />);
  const button = screen.getByRole('button', { name: 'Views', pressed: false });
  expect(button).toHaveStyle({ textDecoration: 'line-through' });
  await user.tab();
  expect(button).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(onClick).toHaveBeenCalledExactlyOnceWith(item);
});

test('avoids redundant chart.update calls on initial mount and updates when animationDuration changes', () => {
  const data = { labels: ['A'], datasets: [{ label: 'Views', data: [1] }] };
  const { rerender } = render(<Chart type="bar" chartData={data} animationDuration={300} />);

  expect(screen.getByRole('img', { name: 'bar chart' })).toBeInTheDocument();
  expect(chartSpies.construct).toHaveBeenCalledTimes(1);
  expect(chartSpies.update).not.toHaveBeenCalled();

  rerender(<Chart type="bar" chartData={data} animationDuration={0} />);

  expect(chartSpies.update).toHaveBeenCalledTimes(1);
});

test('PieChart isolates tooltip state from Chart.js updates on hover', () => {
  const data = {
    labels: ['iOS', 'macOS'],
    datasets: [{ data: [10, 5], backgroundColor: ['#111', '#222'] }],
  };

  render(<PieChart type="doughnut" chartData={data} />);

  expect(chartSpies.construct).toHaveBeenCalledTimes(1);
  const external = chartSpies.construct.mock.calls[0][0].options.plugins.tooltip.external;

  external({
    tooltip: {
      opacity: 1,
      title: ['iOS'],
      labelColors: [{ backgroundColor: '#111' }],
      dataPoints: [{ raw: 10 }],
    },
  });
  external({
    tooltip: {
      opacity: 1,
      title: ['iOS'],
      labelColors: [{ backgroundColor: '#111' }],
      dataPoints: [{ raw: 10 }],
    },
  });

  expect(chartSpies.update).not.toHaveBeenCalled();
});
