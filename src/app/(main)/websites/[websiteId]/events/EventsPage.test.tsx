import { useQuery } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { sharedReports } from '@/app/analyticsPages';
import { getItem, setItem } from '@/lib/storage';
import { setShareData } from '@/store/app';
import { render, screen, waitFor } from '@/test/render';
import { EVENTS_TAB_KEY } from './eventTabs';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  chart: vi.fn(),
  chartReady: Promise.withResolvers<void>(),
  avatarLoaded: vi.fn(),
  properties: vi.fn(),
  profile: vi.fn(),
}));

vi.mock('@/components/hooks/useApi', () => ({ useApi: () => ({ get: mocks.get, useQuery }) }));
vi.mock('../WebsiteControls', () => ({ WebsiteControls: () => null }));
vi.mock('../sessions/SessionProfile', () => {
  mocks.profile();
  return { SessionProfile: () => <div>Session details</div> };
});
vi.mock('@/components/common/Avatar', async importOriginal => {
  mocks.avatarLoaded();
  return importOriginal<typeof import('@/components/common/Avatar')>();
});
vi.mock('./EventProperties', () => {
  mocks.properties();
  return { EventProperties: () => <div>Property details</div> };
});
vi.mock('@/components/charts/BarChart', async () => {
  mocks.chart();
  await mocks.chartReady.promise;
  return { BarChart: () => <div>Event chart</div> };
});

afterEach(() => {
  setShareData(null, null);
  localStorage.clear();
  mocks.get.mockReset();
});

test('a permitted Events share loads all three queries without waiting for Chart.js', async () => {
  setShareData({ parameters: { events: true, sessions: false } }, null);
  const series = Promise.withResolvers<{ x: string; t: string; y: number }[]>();
  const counts = { events: 700, visitors: 25, visits: 40, uniqueEvents: 1 };
  mocks.get.mockImplementation((url: string) => {
    if (url.endsWith('/events/series')) return series.promise;
    if (url.endsWith('/events/stats'))
      return Promise.resolve({ data: { ...counts, comparison: counts } });
    if (url.endsWith('/metrics')) return Promise.resolve([{ x: 'Opened', y: 700 }]);
    if (url.endsWith('/events'))
      return Promise.resolve({
        data: [
          {
            id: 'event-1',
            websiteId: 'site',
            sessionId: 'visitor',
            eventName: 'Checkout',
            createdAt: '2026-10-01T00:00:00Z',
            hasData: true,
          },
        ],
        page: 1,
        pageSize: 50,
        count: 1,
      });
    throw new Error(`Unexpected request: ${url}`);
  });
  expect(mocks.avatarLoaded).not.toHaveBeenCalled();
  await sharedReports.events.preload();
  expect(mocks.avatarLoaded).toHaveBeenCalledOnce();
  await waitFor(() => expect(mocks.chart).toHaveBeenCalledOnce());
  expect(mocks.get).not.toHaveBeenCalled();
  const { user } = render(<sharedReports.events websiteId="site" />, {
    route: '/share/slug/events?session=private',
  });
  expect(await screen.findByText('Opened')).toBeVisible();
  expect(screen.getByRole('group', { name: 'Events' })).toHaveTextContent('700');
  expect(mocks.get.mock.calls.map(([url]) => url).sort()).toEqual([
    '/websites/site/events/series',
    '/websites/site/events/stats',
    '/websites/site/metrics',
  ]);
  expect(mocks.properties).not.toHaveBeenCalled();
  expect(mocks.profile).not.toHaveBeenCalled();
  await act(async () => series.resolve([{ x: 'Opened', t: '2026-10-01T00:00:00Z', y: 700 }]));
  expect((await screen.findByText('Loading')).parentElement).toHaveStyle({ minHeight: '448px' });
  expect(screen.queryByText('Event chart')).not.toBeInTheDocument();
  await act(async () => mocks.chartReady.resolve());
  expect(await screen.findByText('Event chart')).toBeVisible();
  await user.click(screen.getByRole('tab', { name: 'Activity' }));
  expect(screen.getByRole('tabpanel', { name: 'Activity' })).toBeVisible();
  expect(await screen.findByText('Checkout')).toBeVisible();
  expect(screen.getByAltText('Avatar')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Event data' })).toBeVisible();
  expect(mocks.get.mock.calls.slice(3).map(([url]) => url)).toEqual(['/websites/site/events']);
  expect(screen.queryByText('Event chart')).not.toBeInTheDocument();
  expect(getItem(EVENTS_TAB_KEY)).toBe('activity');
  expect(mocks.properties).not.toHaveBeenCalled();
  expect(mocks.profile).not.toHaveBeenCalled();
});

test('restores Activity with only the feed and stats queries', async () => {
  setItem(EVENTS_TAB_KEY, 'activity');
  mocks.get.mockReturnValue(new Promise(() => {}));
  await sharedReports.events.preload();
  expect(mocks.get).not.toHaveBeenCalled();
  render(<sharedReports.events websiteId="site" />, { route: '/websites/site/events' });
  expect(screen.getByRole('tab', { name: 'Activity', selected: true })).toBeVisible();
  expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
  expect(mocks.get.mock.calls.map(([url]) => url).sort()).toEqual([
    '/websites/site/events',
    '/websites/site/events/stats',
  ]);
});

test('restores a saved Properties tab without requesting chart data', async () => {
  setItem(EVENTS_TAB_KEY, 'properties');
  mocks.get.mockReturnValue(new Promise(() => {}));
  await sharedReports.events.preload();
  render(<sharedReports.events websiteId="site" />, { route: '/websites/site/events' });
  expect(await screen.findByText('Property details')).toBeVisible();
  expect(screen.getByRole('tab', { name: 'Properties' })).toHaveAttribute('aria-selected', 'true');
  expect(mocks.get.mock.calls.map(([url]) => url)).toEqual(['/websites/site/events/stats']);
});
