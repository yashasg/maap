'use client';
import { createTheme, ThemeContext } from '@grafana/data';
import { useTheme } from '@umami/react-zen';
import type { ReactNode } from 'react';

// Grafana resolves SVGs relative to the current report URL unless given its build root.
if (typeof window !== 'undefined') {
  Object.assign(window, { __grafana_build_path__: `${process.env.basePath || ''}/grafana/` });
}

function maapTheme(mode: 'light' | 'dark') {
  const dark = mode === 'dark';
  const primary = { main: dark ? '#60a5fa' : '#1d4ed8', contrastText: dark ? '#171717' : '#fff' };
  const surface = dark ? '#171717' : '#fff';
  const raised = dark ? '#262626' : '#fafafa';
  return createTheme({
    name: `Maap ${mode}`,
    colors: {
      mode,
      primary,
      accent: primary,
      text: {
        primary: dark ? '#f5f5f5' : '#171717',
        secondary: dark ? '#a3a3a3' : '#525252',
        link: primary.main,
      },
      background: {
        canvas: raised,
        page: raised,
        primary: surface,
        secondary: dark ? raised : '#f5f5f5',
        elevated: surface,
      },
      action: { selected: dark ? '#173762' : '#dbeafe', selectedBorder: primary.main },
    },
    typography: {
      fontFamily: 'Satoshi, system-ui, sans-serif',
      htmlFontSize: 16,
      fontWeightBold: 700,
    },
  });
}

const themes = { light: maapTheme('light'), dark: maapTheme('dark') };

export function MaapGrafanaProvider({ children }: { children: ReactNode }) {
  const theme = useTheme(state => state.theme);
  return <ThemeContext.Provider value={themes[theme]}>{children}</ThemeContext.Provider>;
}
