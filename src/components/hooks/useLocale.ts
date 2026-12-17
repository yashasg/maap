import { useEffect, useState, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { DEFAULT_LOCALE, LOCALE_CONFIG } from '@/lib/constants';
import { httpGet } from '@/lib/fetch';
import { getDateLocale, getTextDirection, languages, loadDateLocale } from '@/lib/lang';
import { setItem } from '@/lib/storage';
import { setLocale, useApp } from '@/store/app';
import enUS from '../../../public/intl/messages/en-US.json';

const messages = {
  'en-US': enUS,
};

const selector = (state: { locale: string }) => state.locale;
const timeFormatSelector = (state: { timeFormat: string }) => state.timeFormat;
const useLoadStatus = create(() => ({ failed: '' }));
const subscribe = () => () => {};
const pending = new Map<string, Promise<void>>();
let selection = 0;

async function loadMessages(locale: string) {
  const [{ ok, data }] = await Promise.all([
    httpGet(`${process.env.basePath || ''}/intl/messages/${locale}.json`),
    loadDateLocale(locale),
  ]);
  if (!ok || !data?.label) throw new Error(`Unable to load messages for ${locale}`);

  messages[locale] = {
    ...data,
    label: {
      monitoring: enUS.label.monitoring,
      'language-default': enUS.label['language-default'],
      '12-hour': enUS.label['12-hour'],
      '24-hour': enUS.label['24-hour'],
      'time-format': enUS.label['time-format'],
      ...data.label,
    },
    errorTracking: { ...enUS.errorTracking, ...data.errorTracking },
    appReportsNav: { ...enUS.appReportsNav, ...data.appReportsNav },
    workspaceHome: { ...enUS.workspaceHome, ...data.workspaceHome },
    googleAds: { ...enUS.googleAds, ...data.googleAds },
  };
}

async function saveLocale(value: string) {
  const locale = Object.hasOwn(languages, value) ? value : DEFAULT_LOCALE;
  const current = ++selection;
  try {
    if (!messages[locale]) {
      if (!pending.has(locale)) {
        pending.set(
          locale,
          loadMessages(locale).finally(() => pending.delete(locale)),
        );
      }
      await pending.get(locale);
    }
  } catch (error) {
    if (current === selection) {
      console.error('Unable to load locale', locale, error);
      useLoadStatus.setState({ failed: locale });
    }
    return false;
  }
  if (current !== selection) return false;
  try {
    setItem(LOCALE_CONFIG, locale);
  } catch (error) {
    console.error('Unable to persist locale', locale, error);
  }
  setLocale(locale);
  useLoadStatus.setState({ failed: '' });
  return true;
}

export function useLocale() {
  const locale = useApp(selector);
  const timeFormat = useApp(timeFormatSelector);
  const dir = getTextDirection(locale);
  const dateLocale = getDateLocale(locale);

  return { locale, saveLocale, messages, dir, dateLocale, timeFormat };
}

// Resolve URL overrides once, before any reports compute their first week boundary.
export function useLocaleMessages() {
  const { locale, dir } = useLocale();
  const { failed } = useLoadStatus();
  // Static HTML and hydration must show the same shell, before any localized queries mount.
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [initial] = useState(() => {
    const urlLocale =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('locale');
    return urlLocale && Object.hasOwn(languages, urlLocale) ? urlLocale : useApp.getState().locale;
  });
  const [ready, setReady] = useState(
    initial === locale && !!messages[locale] && Object.hasOwn(languages, locale),
  );

  async function load(value: string) {
    if (await saveLocale(value)) setReady(true);
  }

  useEffect(() => {
    if (!ready) void load(initial);
  }, [initial, ready]);

  return { locale, dir, messages, ready: hydrated && ready, failed, load };
}
