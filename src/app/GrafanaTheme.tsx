'use client';
import { createTheme, ThemeContext } from '@grafana/data';
import { useTheme } from '@umami/react-zen';
import type { ReactNode } from 'react';

if (typeof window !== 'undefined') {
  Object.assign(window, { __grafana_build_path__: `${process.env.basePath || ''}/grafana/` });
}

const themes = {
  light: createTheme({ colors: { mode: 'light' } }),
  dark: createTheme({ colors: { mode: 'dark' } }),
};

export function GrafanaTheme({ children }: { children: ReactNode }) {
  const mode = useTheme(state => state.theme);
  return (
    <ThemeContext.Provider value={themes[mode]}>
      {children}
      <div id="grafana-portal-container" />
    </ThemeContext.Provider>
  );
}
