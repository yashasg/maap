import { fireEvent } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { WorldMap } from './WorldMap';

const renderSpy = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ theme: 'light' as 'light' | 'dark' }));

vi.mock('@grafana/ui', async importOriginal => {
  const actual = await importOriginal<typeof import('@grafana/ui')>();
  return {
    ...actual,
    useTheme2: () => ({
      colors: { mode: state.theme },
      isDark: state.theme === 'dark',
    }),
  };
});

vi.mock('react-simple-maps', () => ({
  ComposableMap: ({ children }: any) => {
    renderSpy();
    return <svg>{children}</svg>;
  },
  ZoomableGroup: ({ children }: any) => <g>{children}</g>,
  Geographies: ({ children }: any) =>
    children({
      geographies: [
        { id: 'USA', rsmKey: 'us' },
        { id: 'ATA', rsmKey: 'aq' },
      ],
    }),
  Geography: ({ geography, fill, onMouseOver, onMouseOut }: any) => (
    <path
      data-test={`geo-${geography.rsmKey}`}
      data-fill={fill}
      onMouseOver={onMouseOver}
      onMouseOut={onMouseOut}
    />
  ),
}));

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();
  return {
    ...actual,
    useWebsiteMetricsQuery: () => ({ data: undefined }),
    useLocale: () => ({ locale: 'en-US' }),
    useCountryNames: () => ({ countryNames: { US: 'United States' } }),
    useMessages: () => ({
      t: (v: string) => v,
      labels: { visitors: 'Visitors', unknown: 'Unknown', countries: 'Countries' },
    }),
  };
});

beforeEach(() => {
  state.theme = 'light';
  renderSpy.mockClear();
});

test('omits Antarctica, exposes img role, and does not re-render SVG map on hover', () => {
  render(<WorldMap data={[{ x: 'US', y: 42 }]} />);

  expect(screen.getByRole('img', { name: 'Countries map' })).toBeInTheDocument();
  expect(screen.getByTestId('geo-us')).toBeInTheDocument();
  expect(screen.queryByTestId('geo-aq')).not.toBeInTheDocument();
  const initialRenders = renderSpy.mock.calls.length;

  fireEvent.mouseOver(screen.getByTestId('geo-us'));
  expect(screen.getByText('United States: 42 visitors')).toBeInTheDocument();
  expect(screen.getByRole('tooltip')).toBeInTheDocument();
  expect(renderSpy).toHaveBeenCalledTimes(initialRenders);

  fireEvent.mouseOut(screen.getByTestId('geo-us'));
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

test('recomputes country fills when the Grafana theme changes', () => {
  const data = [
    { x: 'US', y: 42 },
    { x: 'CA', y: 58 },
  ];
  const { rerender } = render(<WorldMap data={data} />);
  const lightFill = screen.getByTestId('geo-us').getAttribute('data-fill');

  state.theme = 'dark';
  rerender(<WorldMap data={data} />);

  expect(screen.getByTestId('geo-us').getAttribute('data-fill')).not.toBe(lightFill);
});
