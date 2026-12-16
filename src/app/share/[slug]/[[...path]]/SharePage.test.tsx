import type { ReactNode } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { eventTabs } from '@/app/(main)/websites/[websiteId]/events/eventTabs';
import { sharedReports } from '@/app/analyticsPages';
import { ShareProvider } from '@/app/share/ShareProvider';
import { ENTITY_TYPE } from '@/lib/constants';
import { setShareData } from '@/store/app';
import { getTestRouter, resetTestNavigation } from '@/test/navigation';
import { render, screen, waitFor } from '@/test/render';
import { SharePage } from './SharePage';

const mockShare = vi.hoisted(() => ({
  slug: 'slug',
  shareId: 'share-1',
  shareType: 1,
  boardId: 'board-1',
  websiteId: 'website-1',
  token: 'share-token',
  parameters: {
    events: true,
    sessions: true,
    theme: undefined as string | undefined,
  },
}));

const initTheme = vi.fn();
const setTheme = vi.fn();
const reports = vi.hoisted(() => ({ websitePending: false, sessions: vi.fn(), realtime: vi.fn() }));

vi.mock('@umami/react-zen', async importOriginal => {
  const actual = await importOriginal<typeof import('@umami/react-zen')>();

  return {
    ...actual,
    useTheme: (select?: (state: { theme: string }) => string) =>
      select ? select({ theme: 'light' }) : { initTheme, theme: 'light', setTheme },
  };
});

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useShareTokenQuery: () => ({
      share: mockShare,
      data: mockShare,
      isLoading: false,
      isFetching: false,
    }),
  };
});

vi.mock('@/app/(main)/boards/[boardId]/BoardViewPage', () => ({
  BoardViewPage: ({ boardId, showActions }: { boardId: string; showActions?: boolean }) => (
    <div>{showActions === false ? `Read only ${boardId}` : 'Editable'}</div>
  ),
}));

vi.mock('@/app/(main)/links/[linkId]/LinkPage', () => ({
  LinkPage: () => <div>link page</div>,
}));

vi.mock('@/app/(main)/pixels/[pixelId]/PixelPage', () => ({
  PixelPage: () => <div>pixel page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/attribution/AttributionPage', () => ({
  AttributionPage: () => <div>attribution page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/breakdown/BreakdownPage', () => ({
  BreakdownPage: () => <div>breakdown page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/funnels/FunnelsPage', () => ({
  FunnelsPage: () => <div>funnels page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/goals/GoalsPage', () => ({
  GoalsPage: () => <div>goals page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/journeys/JourneysPage', () => ({
  JourneysPage: () => <div>journeys page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/performance/PerformancePage', () => ({
  PerformancePage: () => <div>performance page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/retention/RetentionPage', () => ({
  RetentionPage: () => <div>retention page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/revenue/RevenuePage', () => ({
  RevenuePage: () => <div>revenue page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/(reports)/utm/UTMPage', () => ({
  UTMPage: () => <div>utm page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/compare/ComparePage', () => ({
  ComparePage: () => <div>compare page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/events/EventsPage', () => ({
  EventsPage: () => <div>events page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/realtime/RealtimePage', () => {
  reports.realtime();
  return { RealtimePage: () => <div>realtime page</div> };
});

vi.mock('@/app/(main)/websites/[websiteId]/sessions/SessionsPage', () => {
  reports.sessions();
  return { SessionsPage: () => <div>sessions page</div> };
});

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteHeader', () => ({
  WebsiteHeader: () => <div>website header</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/WebsitePage', () => ({
  WebsitePage: () => <div>website page</div>,
}));

vi.mock('@/app/(main)/websites/WebsiteProvider', () => ({
  WebsiteProvider: ({ children }: { children: ReactNode }) =>
    reports.websitePending ? null : <div>{children}</div>,
}));

vi.mock('@/components/common/PageBody', () => ({
  PageBody: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/input/MobileMenuButton', () => ({
  MobileMenuButton: ({
    children,
  }: {
    children: ReactNode | ((props: { close: () => void }) => ReactNode);
  }) => <div>{typeof children === 'function' ? children({ close: () => {} }) : children}</div>,
}));

vi.mock('./ShareFooter', () => ({
  ShareFooter: () => <div>share footer</div>,
}));

vi.mock('@/components/input/LanguageButton', () => ({ LanguageButton: () => null }));
vi.mock('@/components/input/PreferencesButton', () => ({ PreferencesButton: () => null }));

describe('SharePage', () => {
  beforeEach(() => {
    resetTestNavigation();
    mockShare.shareType = ENTITY_TYPE.website;
    mockShare.parameters.events = true;
    mockShare.parameters.theme = undefined;
    reports.websitePending = false;
    initTheme.mockReset();
    setShareData(mockShare, { token: mockShare.token });
  });

  test('starts only the selected report chunk while the shared website is loading', async () => {
    reports.websitePending = true;
    const { rerender } = render(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
      { route: '/share/slug/sessions' },
    );
    await waitFor(() => expect(reports.sessions).toHaveBeenCalledTimes(1));
    expect(reports.realtime).not.toHaveBeenCalled();
    expect(screen.queryByText('sessions page')).not.toBeInTheDocument();
    reports.websitePending = false;
    rerender(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
    );
    expect(await screen.findByText('sessions page')).toBeVisible();
    expect(reports.sessions).toHaveBeenCalledTimes(1);
  });

  test('loads shared boards without signed-in actions or website navigation', async () => {
    mockShare.shareType = ENTITY_TYPE.board;
    render(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
      { route: '/share/slug' },
    );
    expect(await screen.findByText('Read only board-1')).toBeVisible();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  test('does not preload Events or the chart on a restricted share', async () => {
    mockShare.parameters.events = false;
    const events = vi.spyOn(sharedReports.events, 'preload');
    const chart = vi.spyOn(eventTabs.chart, 'preload');
    render(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
      { route: '/share/slug/events' },
    );
    await waitFor(() => expect(getTestRouter().replace).toHaveBeenCalledWith('/share/slug'));
    expect(events).not.toHaveBeenCalled();
    expect(chart).not.toHaveBeenCalled();
  });

  test('keeps navigation and the website header visible while loading an allowed report', async () => {
    const chart = vi.spyOn(eventTabs.chart, 'preload').mockResolvedValue(undefined);
    const { user, rerender } = render(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
      { route: '/share/slug/events' },
    );

    expect(screen.getAllByRole('navigation')).toHaveLength(2);
    expect(screen.getByText('website header')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
    expect(await screen.findByText('events page')).toBeVisible();
    expect(chart).toHaveBeenCalledOnce();
    expect(initTheme).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
    const links = screen.getAllByRole('link', { name: 'Events' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Revenue' })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Theme' })[0]);
    expect(setTheme).toHaveBeenCalledWith('dark');
    mockShare.parameters.theme = 'light';
    rerender(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Theme' })).not.toBeInTheDocument();
  });
});
