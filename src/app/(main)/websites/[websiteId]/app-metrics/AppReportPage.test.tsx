import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { setTimezone, useApp } from '@/store/app';
import { getTestRouter, setTestUrl } from '@/test/navigation';
import { render, screen, waitFor, within } from '@/test/render';
import { AppReportPage } from './AppReportPage';

vi.mock('@/components/hooks/context/useWebsite', () => ({
  useWebsite: () => ({ domain: 'app.ios', name: 'Field Notes' }),
}));
vi.mock('./versions/Screen', () => ({ default: () => <div>Versions body</div> }));

test('Overview shares scoped reads across zoom, Back and Versions without remounting the header', async () => {
  const originalZone = useApp.getState().timezone;
  setTimezone('America/New_York');
  const requests: URLSearchParams[] = [];
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
    const { pathname, searchParams } = new URL(String(input), location.origin);
    if (pathname.endsWith('/app-settings')) {
      return Response.json({ overviewLayout: 'application', colorScheme: 'default' });
    }
    if (!pathname.endsWith('/app-reports/overview')) return Response.json({ data: [] });
    requests.push(searchParams);
    return Response.json({
      range: { timezone: 'America/New_York' },
      summary: { users: 13, mostUsedSdk: 'Swift', usersLastHour: 3, errors: 0, events: 27 },
      dailyUsers: [7, 8, 9].map(day => ({ x: `2026-03-0${day}`, y: day })),
      retention: [],
      dimensions: { appVersion: [], systemVersion: [] },
    });
  });
  const base = '/teams/aaaa/websites/bbbb/app-reports';
  const route = `${base}/overview?date=7day&compare=prev&tag=eq.test`;
  const overview = <AppReportPage websiteId="bbbb" screen="overview" />;
  try {
    const { rerender, user, unmount } = render(overview, { route });
    const header = screen.getByRole('banner');
    expect(requests).toHaveLength(2);
    expect(requests.filter(params => params.has('comparison'))).toHaveLength(1);
    for (const params of requests) {
      expect(params.get('testMode')).toBe('true');
      expect(params.has('tag')).toBe(false);
      expect(params.has('summaryOnly')).toBe(false);
    }
    const chart = await screen.findByRole('listbox', { name: 'Daily active app identities' });
    expect(screen.getAllByText('Swift')).toHaveLength(1);
    expect(screen.getByText('Errors').parentElement).toHaveTextContent('Errors0');
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));
    fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'mouse', clientX: 0 });
    fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'mouse', clientX: 100 });
    setTestUrl(getTestRouter().push.mock.lastCall[0]);
    rerender(<AppReportPage websiteId="bbbb" screen="overview" />);
    await screen.findByRole('listbox', { name: 'Daily active app identities' });
    expect(requests).toHaveLength(4);
    const zoom = requests.slice(2).find(params => !params.has('comparison'));
    expect(Number(zoom.get('startAt'))).toBe(Date.parse('2026-03-07T05:00:00Z'));
    expect(Number(zoom.get('endAt'))).toBe(Date.parse('2026-03-09T03:59:59.999Z'));
    setTestUrl(route);
    rerender(overview);
    await user.click(screen.getByRole('button', { name: /Previous period\)/ }));
    setTestUrl(route.replace('/overview?', '/versions?'));
    rerender(<AppReportPage websiteId="bbbb" screen="versions" />);
    await screen.findByText('Versions body');
    expect(screen.getByRole('banner')).toBe(header);
    expect(within(header).getByText('Swift')).toBeVisible();
    expect(requests).toHaveLength(4);
    unmount();
  } finally {
    fetchSpy.mockRestore();
    setTimezone(originalZone);
  }
});

test('opens the shared timezone preference on demand and persists its keyboard selection', async () => {
  const originalZone = useApp.getState().timezone;
  setTimezone('America/New_York');
  const fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () =>
      Response.json({ error: { message: 'Unavailable' } }, { status: 503 }),
    );
  try {
    const { user, unmount } = render(<AppReportPage websiteId="bbbb" screen="overview" />);
    await user.click(screen.getByRole('button', { name: 'Timezone: America/New_York' }));
    const input = await screen.findByRole('combobox', { name: 'Timezone' });
    await user.click(input);
    await user.keyboard('Tokyo');
    expect(input).toHaveValue('Tokyo');
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(useApp.getState().timezone).toBe('Asia/Tokyo'));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Timezone: Asia/Tokyo' })).toBeVisible();
    expect(localStorage.getItem('umami.timezone')).toBe('"Asia/Tokyo"');
    expect(getTestRouter().push).not.toHaveBeenCalled();
    unmount();
  } finally {
    fetchSpy.mockRestore();
    setTimezone(originalZone);
    localStorage.removeItem('umami.timezone');
  }
});
