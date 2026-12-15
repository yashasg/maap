import {
  APP_COLOR_SCHEMES,
  type AppSettings,
  type AppSettingsResponse,
  OVERVIEW_LAYOUTS,
} from '@/lib/app-settings';
import type { ApiError, ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useModified } from '../useModified';

export type CachedAppDisplaySettings = Pick<AppSettings, 'overviewLayout' | 'colorScheme'>;

export function readCachedAppSettings(websiteId: string): CachedAppDisplaySettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`maap:app-settings:${websiteId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      OVERVIEW_LAYOUTS.includes(parsed?.overviewLayout) &&
      APP_COLOR_SCHEMES.includes(parsed?.colorScheme)
    ) {
      return { overviewLayout: parsed.overviewLayout, colorScheme: parsed.colorScheme };
    }
  } catch {
    // Ignore storage read failures in restricted environments.
  }
  return null;
}

function writeCachedAppSettings(websiteId: string, settings: CachedAppDisplaySettings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`maap:app-settings:${websiteId}`, JSON.stringify(settings));
  } catch {
    // Ignore storage write failures in restricted environments.
  }
}

export function useAppSettingsQuery(
  websiteId: string,
  options?: ReactQueryOptions<AppSettingsResponse>,
) {
  const { get, useQuery } = useApi();
  const { modified } = useModified(`app-settings:${websiteId}`);

  return useQuery({
    queryKey: ['app-settings', { websiteId, modified }],
    queryFn: async ({ signal }) => {
      const data: AppSettingsResponse = await get(
        `/websites/${websiteId}/app-settings`,
        undefined,
        undefined,
        signal,
      );
      signal.throwIfAborted();
      if (data) {
        writeCachedAppSettings(websiteId, {
          overviewLayout: data.overviewLayout,
          colorScheme: data.colorScheme,
        });
      }
      return data;
    },
    enabled: !!websiteId,
    ...options,
  });
}

export function useAppSettingsMutation(websiteId: string) {
  const { post, useMutation } = useApi();
  const { touch } = useModified();
  const mutation = useMutation<AppSettingsResponse, ApiError, AppSettings>({
    mutationFn: settings => post(`/websites/${websiteId}/app-settings`, settings),
  });

  return { ...mutation, touch };
}
