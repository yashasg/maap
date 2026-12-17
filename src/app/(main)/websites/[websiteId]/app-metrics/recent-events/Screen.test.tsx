import { beforeEach, describe, expect, test, vi } from 'vitest';
import { setLocale } from '@/store/app';
import { getTestRouter, resetTestNavigation, setTestUrl } from '@/test/navigation';
import { render, screen, waitFor, within } from '@/test/render';
import { EventsTable } from '../../events/EventsTable';
import RecentEventsScreen from './Screen';

const { useWebsiteEventsQuery } = vi.hoisted(() => ({
  useWebsiteEventsQuery: vi.fn(),
}));
const getEventData = vi.fn();

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWebsiteEventsQuery,
  useEventDataQuery: (websiteId: string, eventId: string) => getEventData(websiteId, eventId),
}));

const event = {
  id: 'event-1',
  websiteId: 'website-1',
  sessionId: 'session-1',
  createdAt: '2026-11-20T09:00:00.000Z',
  hostname: 'app.example.com',
  urlPath: '/checkout',
  urlQuery: '',
  referrerPath: '',
  referrerQuery: '',
  referrerDomain: '',
  country: 'US',
  city: 'Austin',
  device: 'mobile',
  os: 'iOS',
  browser: 'safari',
  pageTitle: '',
  eventType: 2,
  eventName: 'checkout.completed',
  hasData: false,
};

test('Activity links to the scoped session and only requests properties on inspection', async () => {
  getEventData.mockReturnValue({ data: [{ dataKey: 'plan', stringValue: 'pro' }] });
  const { user } = render(
    <EventsTable data={[{ ...event, hasData: true }]} displayMode="cards" />,
    {
      route: '/websites/website-1/events?date=30day',
    },
  );
  expect(screen.getByRole('link', { name: 'Session' })).toHaveAttribute(
    'href',
    '/websites/website-1/events?date=30day&session=session-1',
  );
  expect(getEventData).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: /event data/i }));
  expect(await screen.findByText('plan')).toBeVisible();
  expect(getEventData).toHaveBeenCalledWith('website-1', 'event-1');
});

function mockQuery(overrides = {}) {
  return {
    data: {
      data: [{ ...event, hasData: true }],
      count: 1,
      page: 1,
      pageSize: 50,
    },
    error: null,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe('RecentEventsScreen', () => {
  beforeEach(() => {
    resetTestNavigation();
    useWebsiteEventsQuery.mockReset();
    useWebsiteEventsQuery.mockReturnValue(mockQuery());
  });

  test('shows scoped event data and lets the user inspect one event', async () => {
    getEventData.mockClear().mockReturnValue({ data: [{ dataKey: 'plan', stringValue: 'pro' }] });
    const { user } = render(<RecentEventsScreen websiteId="website-1" />, {
      route: '/websites/website-1/app-reports/recent-events?range=30d&timezone=UTC&testMode=true',
    });

    expect(screen.getByRole('heading', { name: 'Recent Events' })).toBeInTheDocument();
    expect(screen.getByText('checkout.completed')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'View details' })).toBeEmptyDOMElement();
    expect(getEventData).not.toHaveBeenCalled();

    const inspect = screen.getByRole('button', { name: 'Inspect' });
    await user.click(inspect);

    expect(await screen.findByRole('heading', { name: 'checkout.completed' })).toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: 'Event details: checkout.completed' });
    expect(within(dialog).getByText('Austin, United States')).toBeInTheDocument();
    expect(within(dialog).getByText('iOS')).toBeInTheDocument();
    expect(getEventData).toHaveBeenCalledWith('website-1', 'event-1');
    expect(within(dialog).getByText('pro')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(dialog).not.toBeInTheDocument();
    await waitFor(() => expect(inspect).toHaveFocus());
  });

  test('retries failed properties without losing event details and explains an empty result', async () => {
    const refetch = vi.fn();
    getEventData.mockReturnValue({ error: new Error('Unavailable'), refetch });
    const { user, rerender } = render(<RecentEventsScreen websiteId="website-1" />);
    await user.click(screen.getByRole('button', { name: 'Inspect' }));
    const dialog = within(await screen.findByRole('dialog', { name: /Event details/ }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Event properties couldn’t load');
    expect(dialog.getByText('app.example.com/checkout')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledOnce();
    getEventData.mockReturnValue({ data: [] });
    rerender(<RecentEventsScreen websiteId="website-1" />);
    expect(dialog.getByText('No event data is available.')).toBeVisible();
    expect(dialog.getByRole('group', { name: 'Properties' })).toHaveFocus();
  });

  test('drops the inspected event when the feed, app or access changes', async () => {
    vi.stubGlobal('innerWidth', 768);
    try {
      getEventData.mockReturnValue({ data: [{ dataKey: 'plan', stringValue: 'pro' }] });
      const { user, rerender } = render(<RecentEventsScreen websiteId="website-1" />);
      const inspect = async () => {
        await user.click(screen.getByRole('button', { name: 'Inspect' }));
        expect(await screen.findByText('pro')).toBeVisible();
      };
      await inspect();
      setTestUrl('/?testMode=true');
      rerender(<RecentEventsScreen websiteId="website-1" />);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      await inspect();
      const query = mockQuery();
      query.data.data[0].websiteId = 'website-2';
      useWebsiteEventsQuery.mockReturnValue(query);
      rerender(<RecentEventsScreen websiteId="website-2" />);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      await inspect();
      useWebsiteEventsQuery.mockReturnValue({ ...query, error: { status: 403 } });
      rerender(<RecentEventsScreen websiteId="website-2" />);
      expect(screen.queryByText('pro')).not.toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('filters the paged feed without changing website scope', async () => {
    const { user } = render(<RecentEventsScreen websiteId="website-1" />, {
      route:
        '/websites/website-1/app-reports/recent-events?range=30d&timezone=UTC&testMode=true&page=4',
    });

    const events = screen.getByRole('radio', { name: 'Events' });
    expect(events).not.toBeChecked();
    await user.click(events);
    expect(events).toBeChecked();

    await waitFor(() => {
      expect(useWebsiteEventsQuery).toHaveBeenLastCalledWith('website-1', { view: 'events' });
    });

    const url = new URL(getTestRouter().push.mock.lastCall?.[0], window.location.origin);
    expect(url.pathname).toBe('/websites/website-1/app-reports/recent-events');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      range: '30d',
      timezone: 'UTC',
      testMode: 'true',
      page: '1',
    });
  });

  test('keeps the search and results on a failed refresh but hides them after access loss', async () => {
    const refetch = vi.fn();
    const { user, rerender } = render(<RecentEventsScreen websiteId="website-1" />);
    const search = screen.getByRole('searchbox');
    await user.type(search, 'checkout');
    const fail = (status: number) => {
      const error = Object.assign(new Error('Request failed'), { status });
      useWebsiteEventsQuery.mockReturnValue(mockQuery({ error, refetch }));
      rerender(<RecentEventsScreen websiteId="website-1" />);
    };
    fail(503);
    expect(screen.getByRole('alert')).toHaveTextContent('Showing the last available results');
    expect(search).toHaveFocus();
    expect(search).toHaveValue('checkout');
    expect(screen.getByText(event.eventName)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(refetch).toHaveBeenCalledOnce();

    fail(403);
    expect(screen.queryByText(event.eventName)).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to these events');
  });

  test('marks only the English fallback when the heading is translated', () => {
    useWebsiteEventsQuery.mockReturnValue(mockQuery({ data: undefined, isLoading: true }));
    setLocale('fr-FR');
    try {
      const { unmount } = render(<RecentEventsScreen websiteId="website-1" />, {
        locale: 'fr-FR',
        messages: {
          appReportsNav: {
            'recent-events': 'Événements récents',
            'recent-events-description':
              'The latest events sent by your app in the selected range.',
          },
        },
      });
      const heading = screen.getByRole('heading', { name: 'Événements récents' });
      expect(heading.querySelector('[lang="en"]')).toBeNull();
      expect(screen.getByText(/The latest events sent/)).toHaveAttribute('lang', 'en');
      unmount();
    } finally {
      setLocale('en-US');
    }
  });

  test('offers recovery when the feed request fails', async () => {
    const refetch = vi.fn();
    useWebsiteEventsQuery.mockReturnValue(
      mockQuery({ data: undefined, error: new Error('nope'), refetch }),
    );
    const { user } = render(<RecentEventsScreen websiteId="website-1" />);

    expect(screen.getByText('Events could not be loaded')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
