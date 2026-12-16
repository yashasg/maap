import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { useDateRange } from '@/components/hooks/useDateRange';
import { useLocale } from '@/components/hooks/useLocale';
import { LOCALE_CONFIG } from '@/lib/constants';
import { httpGet } from '@/lib/fetch';
import { getDefaultFlagValues } from '@/lib/flags';
import { getItem } from '@/lib/storage';
import { setLocale } from '@/store/app';
import { setTestUrl } from '@/test/navigation';
import { Providers } from './Providers';

vi.mock('@/lib/fetch', () => ({ httpGet: vi.fn() }));
vi.mock('@/components/common/ErrorBoundary', () => ({ ErrorBoundary: ({ children }) => children }));

const config = {
  cloudMode: false,
  privateMode: false,
  sessionDeletionEnabled: false,
  telemetryDisabled: true,
  updatesDisabled: true,
};
const response = { ok: true, status: 200, data: { label: {} } };
const firstWeeks = vi.fn();

function Report() {
  const { locale, saveLocale } = useLocale();
  const { dateRange } = useDateRange();
  firstWeeks(locale, dateRange.startDate.getDay());
  return (
    <button type="button" onClick={() => saveLocale('en-US')}>
      {locale}
    </button>
  );
}

function openReport() {
  render(
    <StrictMode>
      <Providers config={config} flags={getDefaultFlagValues()}>
        <Report />
      </Providers>
    </StrictMode>,
  );
}

afterEach(() => {
  setLocale('en-US');
  localStorage.clear();
  firstWeeks.mockClear();
  vi.mocked(httpGet).mockReset();
});

test('English renders immediately without fetching locale resources', () => {
  setTestUrl('/?date=0week');
  openReport();
  expect(firstWeeks).toHaveBeenNthCalledWith(1, 'en-US', 0);
  expect(httpGet).not.toHaveBeenCalled();
});

test.each([
  ['/login?locale=fr-FR&date=0week', 'en-US', 'fr-FR', 1],
  ['/login?date=0week', 'ar-SA', 'ar-SA', 0],
  ['/websites?locale=fr-FR&date=0week', 'ar-SA', 'fr-FR', 1],
] as const)(
  'hydrates %s before mounting the first localized week',
  async (url, stored, expected, weekStart) => {
    const app = (
      <Providers config={config} flags={getDefaultFlagValues()}>
        <Report />
      </Providers>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(app);
    expect(container.querySelector('[role="status"]')).toHaveAccessibleName('Loading');
    setTestUrl(url);
    setLocale(stored);
    vi.mocked(httpGet).mockResolvedValue(response);
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, app, { onRecoverableError });
    });
    try {
      await within(container).findByRole('button', { name: expected });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(firstWeeks).toHaveBeenNthCalledWith(1, expected, weekStart);
    } finally {
      act(() => root.unmount());
    }
  },
);

test('a direct URL overrides the stored locale before the first weekly report and does not reapply on change', async () => {
  setLocale('ar-SA');
  setTestUrl('/?locale=de-CH&date=0week');
  const request = Promise.withResolvers<typeof response>();
  vi.mocked(httpGet).mockReturnValue(request.promise);
  openReport();
  expect(firstWeeks).not.toHaveBeenCalled();
  expect(httpGet).toHaveBeenCalledExactlyOnceWith('/intl/messages/de-CH.json');
  await act(async () => request.resolve(response));
  const report = await screen.findByRole('button', { name: 'de-CH' });
  expect(firstWeeks).toHaveBeenNthCalledWith(1, 'de-CH', 1);
  expect(getItem(LOCALE_CONFIG)).toBe('de-CH');
  fireEvent.click(report);
  await waitFor(() => expect(getItem(LOCALE_CONFIG)).toBe('en-US'));
  expect(firstWeeks).toHaveBeenLastCalledWith('en-US', 0);
  expect(httpGet).toHaveBeenCalledTimes(1);
});

test('failed stored locale loads can be retried without starting a report with the wrong dates', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setLocale('ur-PK');
  setTestUrl('/?date=0week');
  vi.mocked(httpGet).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(response);
  openReport();
  expect(await screen.findByRole('alert')).toHaveTextContent('ur-PK');
  expect(firstWeeks).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByRole('button', { name: 'ur-PK' });
  expect(document.documentElement.dir).toBe('rtl');
  expect(firstWeeks).toHaveBeenNthCalledWith(1, 'ur-PK', 1);
  expect(httpGet).toHaveBeenCalledTimes(2);
});

test('a missing translation can be recovered with English without another request', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setTestUrl('/?locale=it-IT&date=0week');
  vi.mocked(httpGet).mockResolvedValueOnce({ ok: false, status: 404 });
  openReport();
  fireEvent.click(await screen.findByRole('button', { name: 'Use English' }));
  await screen.findByRole('button', { name: 'en-US' });
  expect(firstWeeks).toHaveBeenNthCalledWith(1, 'en-US', 0);
  expect(httpGet).toHaveBeenCalledTimes(1);
});
