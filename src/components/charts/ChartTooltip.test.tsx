import { colorManipulator, createTheme, ThemeContext } from '@grafana/data';
import { fireEvent } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { WorldMap } from '@/components/metrics/WorldMap';
import { render, screen, waitFor, within } from '@/test/render';
import { ChartAnnotationMarkers } from './ChartAnnotationMarkers';
import { ChartTooltip } from './ChartTooltip';

vi.mock('react-simple-maps', () => ({
  ComposableMap: ({ children }: any) => <svg>{children}</svg>,
  ZoomableGroup: ({ children }: any) => <g>{children}</g>,
  Geographies: ({ children }: any) => children({ geographies: [{ id: 'USA', rsmKey: 'us' }] }),
  Geography: ({ geography, onMouseOver, onMouseOut }: any) => (
    <path data-test={`geo-${geography.rsmKey}`} onMouseOver={onMouseOver} onMouseOut={onMouseOut} />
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
      labels: { visitors: 'Visitors', unknown: 'Unknown', countries: 'Countries', view: 'View' },
    }),
  };
});

describe.each(['light', 'dark'] as const)('%s tooltip contrast', mode => {
  const theme = createTheme({ colors: { mode } });

  function expectReadableTooltip(text: string) {
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent(text);
    expect(tooltip).toHaveStyle({ backgroundColor: theme.components.tooltip.background });
    const { color, backgroundColor } = getComputedStyle(tooltip);
    expect(colorManipulator.getContrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
  }

  test('chart labels are legible', () => {
    render(
      <ThemeContext.Provider value={theme}>
        <ChartTooltip title="Views" color={theme.colors.primary.main} value="42" />
      </ThemeContext.Provider>,
    );
    expectReadableTooltip('Views');
  });

  test('country counts are legible on hover', () => {
    render(
      <ThemeContext.Provider value={theme}>
        <WorldMap data={[{ x: 'US', y: 42 }]} />
      </ThemeContext.Provider>,
    );
    fireEvent.mouseOver(screen.getByTestId('geo-us'));
    expectReadableTooltip('United States: 42 visitors');
  });
});

test('positions the chart tooltip within the viewport without intercepting the pointer', () => {
  render(<ChartTooltip title="Views" value="42" />);
  const tooltip = screen.getByRole('tooltip');
  Object.defineProperties(tooltip, { offsetWidth: { value: 100 }, offsetHeight: { value: 50 } });
  fireEvent.mouseMove(document, { clientX: window.innerWidth, clientY: 5 });
  expect(tooltip).toHaveStyle({
    transform: `translate(${window.innerWidth - 108}px, 8px)`,
    pointerEvents: 'none',
  });
});

test('Grafana annotation tooltip shows the label on hover', async () => {
  const annotations = [
    { id: 'ann-1', date: new Date('2026-01-15T00:00:00Z'), label: 'Release v2' },
  ];
  const { user } = render(
    <ChartAnnotationMarkers
      markers={[
        {
          annotations,
          x: 40,
          y: 20,
        },
      ]}
    />,
  );

  await user.hover(screen.getByRole('button', { name: 'Release v2' }));

  const tooltip = await waitFor(() => screen.getByRole('tooltip'));
  expect(within(tooltip).getByText('Release v2')).toBeVisible();
});
