import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { WorldMap } from '@/components/metrics/WorldMap';
import { render, screen, waitFor } from '@/test/render';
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

const require = createRequire(import.meta.url);
const zenCss = readFileSync(require.resolve('@umami/react-zen/styles.full.css'), 'utf8');

function extractVars(selectorPattern: RegExp): Map<string, string> {
  const vars = new Map<string, string>();
  const matches = [...zenCss.matchAll(selectorPattern)];
  expect(
    matches.length,
    `Missing ${selectorPattern} block in @umami/react-zen/styles.full.css`,
  ).toBeGreaterThan(0);

  for (const match of matches) {
    for (const [, name, value] of match[1].matchAll(/(--zen-[a-z0-9-]+)\s*:\s*([^;]+)/g)) {
      vars.set(name, value.trim());
    }
  }
  return vars;
}

const rootVars = extractVars(/:root\s*\{([^}]+)\}/g);
const themeVars = {
  light: new Map([...rootVars, ...extractVars(/\[data-theme=["']?light["']?\]\s*\{([^}]+)\}/g)]),
  dark: new Map([
    ...rootVars,
    ...extractVars(/\[data-theme=["']?dark["']?\](?:,\s*\.dark)?\s*\{([^}]+)\}/g),
  ]),
};

function resolveColor(rawValue: string, tokens: Map<string, string>, depth = 0): string {
  expect(depth, `Cycle resolving CSS value: ${rawValue}`).toBeLessThan(8);
  const value = rawValue.trim();
  const varMatch = value.match(/^var\(\s*(--[a-z0-9-]+)(?:\s*,.*)?\)$/i);
  if (!varMatch) return value;

  const token = varMatch[1];
  const resolved = tokens.get(token);
  if (!resolved) {
    throw new Error(`Undefined CSS custom property ${token} in @umami/react-zen`);
  }
  return resolveColor(resolved, tokens, depth + 1);
}

function getLightness(color: string): number {
  const normalized = color.trim().toLowerCase();
  if (normalized === '#fff' || normalized === '#ffffff') return 1;
  if (normalized === '#000' || normalized === '#000000') return 0;

  const oklch = normalized.match(/^oklch\(\s*([\d.]+)%/);
  if (!oklch) {
    throw new Error(`Unexpected resolved color format: ${color}`);
  }
  return Number(oklch[1]) / 100;
}

function findStyledContainer(element: HTMLElement): HTMLElement {
  let current: HTMLElement | null = element;
  while (current && !current.style.backgroundColor) {
    current = current.parentElement;
  }
  if (!current) {
    throw new Error('Expected tooltip container with inline backgroundColor');
  }
  return current;
}

function expectContrastingTooltip(container: HTMLElement) {
  expect(container.style.backgroundColor).toBeTruthy();
  expect(container.style.color).toBeTruthy();

  for (const [theme, tokens] of Object.entries(themeVars)) {
    const bg = resolveColor(container.style.backgroundColor, tokens);
    const fg = resolveColor(container.style.color, tokens);
    const diff = Math.abs(getLightness(fg) - getLightness(bg));

    expect(
      diff,
      `Insufficient ${theme}-mode tooltip contrast: color=${fg} on background=${bg}`,
    ).toBeGreaterThanOrEqual(0.5);
  }
}

test('ChartTooltip uses defined contrasting tokens in light and dark themes', () => {
  render(<ChartTooltip title="Views" color="#3b82f6" value="42" />);

  expectContrastingTooltip(findStyledContainer(screen.getByText('Views')));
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

test('WorldMap hover tooltip uses defined contrasting tokens in light and dark themes', () => {
  render(<WorldMap data={[{ x: 'US', y: 42 }]} />);

  fireEvent.mouseOver(screen.getByTestId('geo-us'));
  expectContrastingTooltip(findStyledContainer(screen.getByText('United States: 42 visitors')));
});

test('ChartAnnotationMarkers tooltip uses defined contrasting tokens in light and dark themes', async () => {
  const { user } = render(
    <ChartAnnotationMarkers
      markers={[
        {
          annotations: [
            { id: 'ann-1', date: new Date('2026-01-15T00:00:00Z'), label: 'Release v2' },
          ],
          x: 40,
          y: 20,
        },
      ]}
    />,
  );

  await user.hover(screen.getByRole('button', { name: 'Release v2' }));

  const label = await waitFor(() => screen.getByText('Release v2'));
  expectContrastingTooltip(findStyledContainer(label));
});
