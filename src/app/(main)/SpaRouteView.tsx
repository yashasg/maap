'use client';
import { usePathname } from 'next/navigation';
import { type ComponentType, type ReactNode, useContext, useEffect } from 'react';
import { WebsiteLayout } from '@/app/(main)/websites/[websiteId]/WebsiteLayout';
import { BoardViewPage, LinkPage, PixelPage, sharedReports } from '@/app/analyticsPages';
import { clientComponent } from '@/app/clientComponent';
import NotFound from '@/app/not-found';
import {
  SpaNavigationContext,
  SpaNavigationRegisterContext,
} from '@/components/hooks/useNavigation';
import { AdminLayout } from './admin/AdminLayout';
import { SettingsLayout } from './settings/SettingsLayout';
import { AppReportPage, PropertyHome } from './websites/[websiteId]/app-metrics/AppReportPage';
import { isAppReport } from './websites/[websiteId]/app-metrics/sections';

const AdminTeamPage = clientComponent(
  async () => (await import('./admin/teams/[teamId]/AdminTeamPage')).AdminTeamPage,
);
const UserPage = clientComponent(
  async () => (await import('./admin/users/[userId]/UserPage')).UserPage,
);
const TeamSettingsPage = clientComponent(
  async () => (await import('./settings/teams/[teamId]/TeamSettingsPage')).TeamSettingsPage,
);
const WebsiteSettingsPage = clientComponent(
  async () =>
    (await import('./settings/websites/[websiteId]/WebsiteSettingsPage')).WebsiteSettingsPage,
);
const SessionProfile = clientComponent(
  async () => (await import('./websites/[websiteId]/sessions/SessionProfile')).SessionProfile,
);
const ErrorIssuePage = clientComponent(
  async () =>
    (await import('./websites/[websiteId]/errors/[issueId]/ErrorIssuePage')).ErrorIssuePage,
);
const ReplayPlayback = clientComponent(
  async () =>
    (await import('./websites/[websiteId]/replays/[replayId]/ReplayPlayback')).ReplayPlayback,
);
const LinkEditPage = clientComponent(
  async () => (await import('./links/[linkId]/edit/LinkEditPage')).LinkEditPage,
);
const PixelEditPage = clientComponent(
  async () => (await import('./pixels/[pixelId]/edit/PixelEditPage')).PixelEditPage,
);
const BoardDesignPage = clientComponent(
  async () => (await import('./boards/[boardId]/BoardEditPage')).BoardDesignPage,
);
const BoardEditPage = clientComponent(
  async () => (await import('./boards/[boardId]/edit/BoardEditPage')).BoardEditPage,
);
const TestConsolePage = clientComponent(
  async () => (await import('./console/[websiteId]/TestConsolePage')).TestConsolePage,
);

const WEBSITE_PAGES: Record<string, ComponentType<{ websiteId: string }>> = {
  '': PropertyHome,
  ...sharedReports,
  settings: clientComponent(
    async () => (await import('./websites/[websiteId]/settings/SettingsPage')).SettingsPage,
  ),
  segments: clientComponent(
    async () => (await import('./websites/[websiteId]/segments/SegmentsPage')).SegmentsPage,
  ),
  cohorts: clientComponent(
    async () => (await import('./websites/[websiteId]/cohorts/CohortsPage')).CohortsPage,
  ),
  errors: clientComponent(
    async () => (await import('./websites/[websiteId]/errors/ErrorsPage')).ErrorsPage,
  ),
  replays: clientComponent(
    async () => (await import('./websites/[websiteId]/replays/ReplaysPage')).ReplaysPage,
  ),
  heatmaps: clientComponent(
    async () =>
      (await import('./websites/[websiteId]/(reports)/heatmaps/HeatmapsPage')).HeatmapsPage,
  ),
  'google-ads': clientComponent(
    async () => (await import('./websites/[websiteId]/google-ads/GoogleAdsPage')).GoogleAdsPage,
  ),
  'search-console': clientComponent(
    async () =>
      (await import('./websites/[websiteId]/search-console/SearchConsolePage')).SearchConsolePage,
  ),
};

// Only the prerendered websites shell dispatches by URL. Next-rendered pages keep their layouts and modal slots.
export function SpaRouteView({ children }: { children: ReactNode }) {
  const registerSpaShell = useContext(SpaNavigationRegisterContext);

  useEffect(() => registerSpaShell?.(), [registerSpaShell]);

  return (
    <SpaNavigationContext.Provider value={true}>
      <RouteView>{children}</RouteView>
    </SpaNavigationContext.Provider>
  );
}

function RouteView({ children }: { children: ReactNode }) {
  const normalizedPath = usePathname()
    .replace(/^\/teams\/[0-9a-f-]{36}(?=\/|$)/i, '')
    .replace(/\/+$/, '');
  if (!normalizedPath || normalizedPath === '/websites') return children;
  const websiteMatch = normalizedPath.match(/^\/websites\/([0-9a-f-]{36})(?:\/(.*))?$/i);

  if (websiteMatch) {
    const websiteId = websiteMatch[1];
    const subpath = (websiteMatch[2] || '').replace(/\/+$/, '');
    const [section, id, extra] = subpath.split('/');
    let page: ReactNode;
    if (extra === undefined && id && section === 'app-reports' && isAppReport(id))
      page = <AppReportPage websiteId={websiteId} screen={id} />;
    else if (extra === undefined && id && section === 'sessions')
      page = <SessionProfile websiteId={websiteId} sessionId={id} />;
    else if (extra === undefined && id && section === 'replays')
      page = <ReplayPlayback websiteId={websiteId} replayId={id} />;
    else if (extra === undefined && id && section === 'errors')
      page = <ErrorIssuePage websiteId={websiteId} issueId={id} />;
    else if (Object.hasOwn(WEBSITE_PAGES, subpath)) {
      const Page = WEBSITE_PAGES[subpath];
      page = <Page websiteId={websiteId} />;
    } else return <NotFound />;
    return (
      <WebsiteLayout key={websiteId} websiteId={websiteId}>
        {page}
      </WebsiteLayout>
    );
  }

  const linkMatch = normalizedPath.match(/^\/links\/([0-9a-f-]{36})(?:\/(edit))?$/i);
  if (linkMatch) {
    return linkMatch[2] ? (
      <LinkEditPage linkId={linkMatch[1]} />
    ) : (
      <LinkPage linkId={linkMatch[1]} />
    );
  }

  const pixelMatch = normalizedPath.match(/^\/pixels\/([0-9a-f-]{36})(?:\/(edit))?$/i);
  if (pixelMatch) {
    return pixelMatch[2] ? (
      <PixelEditPage pixelId={pixelMatch[1]} />
    ) : (
      <PixelPage pixelId={pixelMatch[1]} />
    );
  }

  const board = normalizedPath.match(/^\/boards\/([0-9a-f-]{36})(?:\/(edit|design))?$/i);
  if (board) {
    const Page =
      board[2] === 'edit' ? BoardEditPage : board[2] === 'design' ? BoardDesignPage : BoardViewPage;
    return <Page key={board[1]} boardId={board[1]} />;
  }
  const details = normalizedPath.match(
    /^\/(admin\/(?:users|teams|websites)|settings\/(?:teams|websites)|console)\/([0-9a-f-]{36})$/i,
  );
  if (details) {
    const [, route, id] = details;
    switch (route) {
      case 'console':
        return <TestConsolePage websiteId={id} />;
      case 'admin/users':
        return (
          <AdminLayout>
            <UserPage userId={id} />
          </AdminLayout>
        );
      case 'admin/teams':
        return (
          <AdminLayout>
            <AdminTeamPage teamId={id} />
          </AdminLayout>
        );
      case 'admin/websites':
        return (
          <AdminLayout>
            <WebsiteSettingsPage websiteId={id} />
          </AdminLayout>
        );
      case 'settings/teams':
        return (
          <SettingsLayout>
            <TeamSettingsPage teamId={id} />
          </SettingsLayout>
        );
      case 'settings/websites':
        return (
          <SettingsLayout>
            <WebsiteSettingsPage websiteId={id} />
          </SettingsLayout>
        );
    }
  }
  return <NotFound />;
}
