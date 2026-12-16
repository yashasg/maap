export const OVERVIEW_LAYOUTS = ['application', 'website'] as const;
export const APP_COLOR_SCHEMES = ['default', 'vibrant', 'high-contrast', 'emo'] as const;
export const REVENUE_DISPLAY_MODES = ['none', 'revenuecat'] as const;

export type OverviewLayout = (typeof OVERVIEW_LAYOUTS)[number];
export type AppColorScheme = (typeof APP_COLOR_SCHEMES)[number];
export type RevenueDisplayMode = (typeof REVENUE_DISPLAY_MODES)[number];

export type AppSettings = {
  overviewLayout: OverviewLayout;
  colorScheme: AppColorScheme;
  revenueDisplayMode: RevenueDisplayMode;
};

export type AppSettingsResponse = AppSettings & {
  websiteId: string;
  canWrite: boolean;
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  overviewLayout: 'application',
  colorScheme: 'default',
  revenueDisplayMode: 'none',
};

const aubergine = '#512049';
const silver = '#d6d7df';
const marigold = '#ffcb32';

// Shared with the report shell without loading Grafana outside the lazy Overview.
export function overviewColors(dark: boolean) {
  return {
    primary: dark ? '#dfa3d4' : aubergine,
    onPrimary: dark ? '#30142c' : '#ffffff',
    secondary: marigold,
    onSecondary: aubergine,
    canvas: dark ? '#191a1e' : silver,
    surface: dark ? '#26272d' : '#fafafd',
    raised: dark ? '#303137' : '#e9eaef',
    subtle: dark ? '#383940' : '#edeef3',
    border: dark ? '#494b55' : '#c8cad4',
    text: dark ? '#f6f6f9' : '#2b1929',
    muted: dark ? '#c4c5cf' : '#585963',
    // Use a deeper marigold for thin strokes on a light surface.
    comparison: dark ? marigold : '#996900',
  };
}

export const APP_COLOR_PALETTES: Record<AppColorScheme, readonly string[]> = {
  default: [aubergine, marigold, silver],
  vibrant: ['#f47f68', '#f7b927', '#dfe923', '#219bc4', '#277c9f', '#bd654e', '#d452c3', '#e35e89'],
  'high-contrast': [
    '#ef806a',
    '#2385ef',
    '#43bd68',
    '#6c5bd3',
    '#ee3f72',
    '#a64fc6',
    '#52b6d8',
    '#ffc51b',
  ],
  emo: ['#29292d', '#202024', '#5d5d66', '#e43f3f'],
};
