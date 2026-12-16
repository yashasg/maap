import { enUS, fr } from 'date-fns/locale';
import { describe, expect, test, vi } from 'vitest';
import { getDateLocale, getTextDirection, loadDateLocale } from './lang';

describe('getDateLocale', () => {
  test('returns the configured date-fns locale synchronously on the server', () => {
    vi.stubGlobal('window', undefined);
    try {
      expect(getDateLocale('fr-FR')).toBe(fr);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('keeps both English conventions synchronous and shares browser locales across aliases', async () => {
    expect(getDateLocale('en-GB').options.weekStartsOn).toBe(1);
    expect(getDateLocale('en-US')).toBe(enUS);
    await loadDateLocale('de-CH');
    expect(getDateLocale('de-DE').code).toBe('de');
    expect(getDateLocale('de-CH')).toBe(getDateLocale('de-DE'));
    await loadDateLocale('ur-PK');
    expect(getDateLocale('ur-PK').code).toBe('uk');
    expect(getTextDirection('ur-PK')).toBe('rtl');
  });

  test('falls back to en-US for unknown locales', () => {
    expect(getDateLocale('xx-XX')).toBe(enUS);
  });

  test('falls back to en-US when a language has no dateLocale', () => {
    expect(getDateLocale('fo-FO')).toBe(enUS);
  });
});

describe('getTextDirection', () => {
  test('returns rtl for right-to-left languages', () => {
    expect(getTextDirection('ar-SA')).toBe('rtl');
    expect(getTextDirection('fa-IR')).toBe('rtl');
    expect(getTextDirection('he-IL')).toBe('rtl');
    expect(getTextDirection('ur-PK')).toBe('rtl');
  });

  test('returns ltr for left-to-right languages', () => {
    expect(getTextDirection('en-US')).toBe('ltr');
    expect(getTextDirection('fr-FR')).toBe('ltr');
  });

  test('falls back to ltr for unknown locales', () => {
    expect(getTextDirection('xx-XX')).toBe('ltr');
  });
});
