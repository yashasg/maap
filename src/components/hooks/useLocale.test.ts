import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_TIME_FORMAT, LOCALE_CONFIG, TIME_FORMATS } from '@/lib/constants';
import { httpGet } from '@/lib/fetch';
import { getItem } from '@/lib/storage';
import { setLocale, setTimeFormat } from '@/store/app';
import { useLocale } from './useLocale';

vi.mock('@/lib/fetch', () => ({ httpGet: vi.fn() }));

describe('useLocale', () => {
  afterEach(() => {
    setTimeFormat(DEFAULT_TIME_FORMAT);
    setLocale('en-US');
    localStorage.clear();
  });

  test.each([
    { locale: 'de-DE', workspaceHome: { apps: 'Anwendungen' } },
    { locale: 'ar-SA', workspaceHome: undefined },
  ])('fills missing $locale workspace labels from English', async ({ locale, workspaceHome }) => {
    vi.mocked(httpGet).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { label: {}, workspaceHome },
    });
    const { result } = renderHook(() => useLocale());
    await act(async () => {
      await result.current.saveLocale(locale);
    });
    expect(result.current.messages[locale].workspaceHome).toEqual({
      ...result.current.messages['en-US'].workspaceHome,
      ...workspaceHome,
    });
    expect(result.current.messages[locale].label['next-period']).toBe('Next period');
    expect(result.current.messages[locale].label['more-ranges']).toBe('More ranges');
  });

  test('an older language request cannot overwrite a later choice or its clock override', async () => {
    const response = { ok: true, status: 200, data: { label: {} } };
    const deferred = Promise.withResolvers<typeof response>();
    vi.mocked(httpGet).mockReturnValueOnce(deferred.promise).mockResolvedValueOnce(response);
    const { result } = renderHook(() => useLocale());
    const slow = result.current.saveLocale('fr-FR');
    await act(async () => {
      setTimeFormat(TIME_FORMATS.h12);
      await result.current.saveLocale('de-CH');
      deferred.resolve(response);
      await slow;
    });
    expect(result.current.locale).toBe('de-CH');
    expect(getItem(LOCALE_CONFIG)).toBe('de-CH');
    expect(result.current.dateLocale.code).toBe('de');
    expect(result.current.dateLocale.formatLong.time({ width: 'short' })).toBe('h:mm a');
  });

  test('re-renders consumers and refreshes dateLocale when the clock format changes', () => {
    const { result } = renderHook(() => useLocale());

    expect(result.current.timeFormat).toBe(DEFAULT_TIME_FORMAT);
    expect(result.current.dateLocale.formatLong.time({ width: 'short' })).toBe('h:mm a');

    act(() => {
      setTimeFormat(TIME_FORMATS.h24);
    });

    expect(result.current.timeFormat).toBe(TIME_FORMATS.h24);
    expect(result.current.dateLocale.formatLong.time({ width: 'short' })).toBe('HH:mm');
  });
});
