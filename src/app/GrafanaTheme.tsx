'use client';
import { createTheme, ThemeContext } from '@grafana/data';
import type { ReactNode } from 'react';
import { cacheStore } from 'react-inlinesvg';
import { useTheme } from '@/components/hooks/useTheme';

if (typeof window !== 'undefined') {
  const buildPath = `${process.env.basePath || ''}/grafana/`;
  Object.assign(window, { __grafana_build_path__: buildPath });
  const icons = {
    times: process.env.grafanaCloseIcon,
    'angle-right': process.env.grafanaSubmenuIcon,
  };
  for (const [name, content] of Object.entries(icons)) {
    if (content)
      cacheStore.set(`${buildPath}img/icons/unicons/${name}.svg`, { content, status: 'loaded' });
  }
}

const themes = {
  light: createTheme({ colors: { mode: 'light' } }),
  dark: createTheme({ colors: { mode: 'dark' } }),
};

export function GrafanaTheme({ children }: { children: ReactNode }) {
  const { theme: mode } = useTheme();
  return (
    <ThemeContext.Provider value={themes[mode]}>
      {children}
      <div id="grafana-portal-container" />
    </ThemeContext.Provider>
  );
}
