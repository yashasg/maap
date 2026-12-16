'use client';
import { createTheme, type GrafanaTheme2, ThemeContext } from '@grafana/data';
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

export const themes = {
  light: createTheme({ colors: { mode: 'light' } }),
  dark: createTheme({ colors: { mode: 'dark' } }),
};

function themeRule(selector: string, { colors, shape }: GrafanaTheme2) {
  const { text, background, border, action } = colors;
  const groups = { text, background, border, action, radius: shape.radius };
  const declarations = [`color-scheme:${colors.mode}`, `--gf-accent-main:${colors.accent.main}`];
  for (const [group, values] of Object.entries(groups)) {
    for (const [field, value] of Object.entries(values)) {
      if (typeof value === 'string') declarations.push(`--gf-${group}-${field}:${value}`);
    }
  }
  for (const group of ['primary', 'secondary', 'error', 'success', 'warning', 'info'] as const) {
    for (const field of [
      'main',
      'text',
      'contrastText',
      'transparent',
      'shade',
      'border',
    ] as const) {
      declarations.push(`--gf-${group}-${field}:${colors[group][field]}`);
    }
  }
  return `${selector}{${declarations.join(';')}}`;
}

const documentStyles =
  themeRule(':root', themes.light) + themeRule(':root[data-theme="dark"]', themes.dark);

export function GrafanaTheme({ children }: { children: ReactNode }) {
  const { theme: mode } = useTheme();
  return (
    <ThemeContext.Provider value={themes[mode]}>
      <style>{documentStyles}</style>
      {children}
      <div id="grafana-portal-container" style={{ zIndex: themes[mode].zIndex.portal }} />
    </ThemeContext.Provider>
  );
}
