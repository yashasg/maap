'use client';
import { createTheme, ThemeContext } from '@grafana/data';
import { useTheme } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { overviewColors } from '@/lib/app-settings';

// Grafana resolves SVGs relative to the current report URL unless given its build root.
if (typeof window !== 'undefined') {
  Object.assign(window, { __grafana_build_path__: `${process.env.basePath || ''}/grafana/` });
}

function maapTheme(mode: 'light' | 'dark') {
  const dark = mode === 'dark';
  const colors = overviewColors(dark);
  const primary = {
    main: colors.primary,
    contrastText: colors.onPrimary,
    text: colors.primary,
    border: colors.primary,
  };
  return createTheme({
    name: `Maap ${mode}`,
    colors: {
      mode,
      primary,
      accent: primary,
      // Grafana layers the same tint on the banner and its hovered action.
      error: { text: dark ? '#ff91b3' : '#820c3e' },
      warning: { text: dark ? colors.secondary : '#743c00' },
      secondary: {
        main: colors.secondary,
        contrastText: colors.onSecondary,
        text: colors.comparison,
        border: colors.comparison,
        subtleBorder: colors.comparison,
      },
      text: {
        primary: colors.text,
        secondary: colors.muted,
        disabled: dark ? colors.muted : '#4a4b55',
        link: primary.main,
      },
      background: {
        canvas: colors.canvas,
        page: colors.canvas,
        primary: colors.surface,
        secondary: colors.subtle,
        elevated: colors.surface,
      },
      border: { weak: colors.border, strong: colors.primary },
      action: {
        selected: dark ? '#53354e' : '#efe1ed',
        selectedBorder: colors.primary,
        focus: colors.subtle,
      },
    },
    components: {
      badge: {
        darkgrey: { background: colors.subtle, border: colors.border, text: colors.muted },
        brand: { background: colors.secondary, border: colors.secondary, text: colors.onSecondary },
      },
    },
    typography: {
      fontFamily: 'Satoshi, system-ui, sans-serif',
      htmlFontSize: 16,
      fontWeightBold: 700,
    },
  });
}

const themes = { light: maapTheme('light'), dark: maapTheme('dark') };

export function MaapGrafanaProvider({
  children,
  preview,
}: {
  children: ReactNode;
  preview?: 'light' | 'dark';
}) {
  const theme = useTheme(state => state.theme);
  return <ThemeContext.Provider value={themes[preview ?? theme]}>{children}</ThemeContext.Provider>;
}
