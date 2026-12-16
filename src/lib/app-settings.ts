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
