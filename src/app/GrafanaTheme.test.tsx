import { useTheme2 } from '@grafana/ui';
import { act, renderHook } from '@testing-library/react';
import { useTheme } from '@umami/react-zen';
import { expect, test } from 'vitest';
import { GrafanaTheme } from './GrafanaTheme';

test('follows mode changes and reuses the stock Grafana themes', () => {
  const initial = useTheme.getState().theme;
  try {
    useTheme.setState({ theme: 'light' });
    const { result } = renderHook(useTheme2, { wrapper: GrafanaTheme });
    const light = result.current;
    expect(light.isLight).toBe(true);
    act(() => useTheme.setState({ theme: 'dark' }));
    expect(result.current.isDark).toBe(true);
    act(() => useTheme.setState({ theme: 'light' }));
    expect(result.current).toBe(light);
  } finally {
    act(() => useTheme.setState({ theme: initial }));
  }
});
