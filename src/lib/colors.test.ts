import { createTheme } from '@grafana/data';
import { colord } from 'colord';
import { describe, expect, test } from 'vitest';
import { getColor, getSeriesColors, getThemeColors, hex2RGB, hex6, rgb2Hex } from './colors';

describe('hex6', () => {
  test('is deterministic for the same input', () => {
    expect(hex6('umami')).toBe(hex6('umami'));
  });

  test('returns a 6-character hex string', () => {
    expect(hex6('anything')).toMatch(/^[0-9a-f]{6}$/);
  });

  test('produces different hashes for different inputs', () => {
    expect(hex6('a')).not.toBe(hex6('b'));
  });
});

describe('hex2RGB', () => {
  test('converts a hex color to RGB channels', () => {
    expect(hex2RGB('#2680eb')).toEqual({ r: 0x26, g: 0x80, b: 0xeb });
  });

  test('works without a leading hash', () => {
    expect(hex2RGB('ffffff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hex2RGB('000000')).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe('rgb2Hex', () => {
  test('joins channels into a hex string', () => {
    expect(rgb2Hex(0x26, 0x80, 0xeb)).toBe('2680eb');
  });

  test('applies the given prefix', () => {
    expect(rgb2Hex(0xff, 0xff, 0xff, '#')).toBe('#ffffff');
  });

  test('zero-pads channels below 0x10', () => {
    expect(rgb2Hex(0x05, 0x00, 0x0a)).toBe('05000a');
  });

  test('round-trips with hex2RGB for full-byte channels', () => {
    const hex = '2680eb';
    const { r, g, b } = hex2RGB(hex);
    expect(rgb2Hex(r, g, b)).toBe(hex);
  });
});

describe('getColor', () => {
  test('is deterministic for the same seed', () => {
    expect(getColor('umami')).toBe(getColor('umami'));
  });

  test('produces different colors for different seeds', () => {
    expect(getColor('a')).not.toBe(getColor('b'));
  });
});

describe.each(['light', 'dark'] as const)('%s visualization colors', mode => {
  const theme = createTheme({ colors: { mode } });

  test('resolves every ordered palette name to a renderer-ready color', () => {
    const series = getSeriesColors(theme);
    expect(series).toHaveLength(theme.visualization.palette.length);
    expect(series.every(color => colord(color).isValid())).toBe(true);
    expect(
      getSeriesColors(
        createTheme({ colors: { mode }, visualization: { palette: ['red', 'blue'] } }),
      ),
    ).toEqual([
      theme.visualization.getColorByName('red'),
      theme.visualization.getColorByName('blue'),
    ]);
  });

  test('uses the current surface, text and accent for chart and map renderers', () => {
    const { colors } = getThemeColors(theme);
    expect(colors.map.fillColor).toBe(theme.colors.background.secondary);
    expect(colors.map.baseColor).toBe(theme.colors.primary.main);
    expect(colors.chart.text).toBe(theme.colors.text.secondary);
    expect(colord(colors.chart.visitors.backgroundColor).alpha()).toBeGreaterThan(
      colord(colors.chart.views.backgroundColor).alpha(),
    );
  });
});
