import { colorManipulator } from '@grafana/data';
import { Button, useTheme2 } from '@grafana/ui';
import { act, render, renderHook, screen } from '@testing-library/react';
import { useTheme } from '@umami/react-zen';
import { expect, test } from 'vitest';
import { overviewColors } from '@/lib/app-settings';
import { MaapGrafanaProvider } from './MaapGrafanaProvider';

function Probe() {
  const theme = useTheme2();
  return <Button>{theme.name}</Button>;
}

test.each(['light', 'dark'])('keeps Overview controls and chart lines legible in %s mode', mode => {
  const { getContrastRatio } = colorManipulator;
  const colors = overviewColors(mode === 'dark');
  expect(getContrastRatio(colors.primary, colors.onPrimary)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(colors.secondary, colors.onSecondary)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(colors.primary, colors.canvas)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(colors.muted, colors.subtle)).toBeGreaterThanOrEqual(4.5);
  for (const line of [colors.primary, colors.comparison]) {
    expect(getContrastRatio(line, colors.surface)).toBeGreaterThanOrEqual(3);
  }
});

test.each(['light', 'dark'] as const)('keeps Retry legible on tinted %s banners', preview => {
  const { getContrastRatio, onBackground } = colorManipulator;
  const { result } = renderHook(useTheme2, {
    wrapper: ({ children }) => (
      <MaapGrafanaProvider preview={preview}>{children}</MaapGrafanaProvider>
    ),
  });
  const { background, error, warning, text } = result.current.colors;
  for (const severity of [error, warning]) {
    for (const base of [background.canvas, background.primary]) {
      const banner = onBackground(severity.transparent, base).toHexString();
      expect(getContrastRatio(severity.text, severity.transparent, banner)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(getContrastRatio(text.disabled, banner)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('follows Zen theme changes without changing Grafana defaults outside the pilot', () => {
  const initial = useTheme.getState().theme;
  try {
    useTheme.setState({ theme: 'light' });
    render(
      <>
        <Probe />
        <MaapGrafanaProvider>
          <Probe />
        </MaapGrafanaProvider>
      </>,
    );
    const pilot = screen.getByRole('button', { name: 'Maap light' });
    const outside = screen.getByRole('button', { name: 'Dark' });
    const lightStyle = pilot.className;
    act(() => useTheme.setState({ theme: 'dark' }));
    expect(pilot).toHaveTextContent('Maap dark');
    expect(pilot.className).not.toBe(lightStyle);
    expect(outside).toHaveTextContent('Dark');
  } finally {
    act(() => useTheme.setState({ theme: initial }));
  }
});
