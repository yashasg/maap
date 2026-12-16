'use client';
import { usePathname } from 'next/navigation';
import { type ComponentType, lazy, type ReactNode, Suspense, useContext, useEffect } from 'react';
import { WebsiteLayout } from '@/app/(main)/websites/[websiteId]/WebsiteLayout';
import { BoardViewPage, LinkPage, PixelPage, sharedReports } from '@/app/analyticsPages';
import NotFound from '@/app/not-found';
import { PageLoading } from '@/app/PageLoading';
import {
  SpaNavigationContext,
  SpaNavigationRegisterContext,
} from '@/components/hooks/useNavigation';
import { AdminLayout } from './admin/AdminLayout';
import { SettingsLayout } from './settings/SettingsLayout';
import { AppReportPage, PropertyHome } from './websites/[websiteId]/app-metrics/AppReportPage';
import { isAppReport } from './websites/[websiteId]/app-metrics/sections';

const AdminTeamPage = lazy(async () => ({
  default: (await import('./admin/teams/[teamId]/AdminTeamPage')).AdminTeamPage,
}));
const UserPage = lazy(async () => ({
  default: (await import('./admin/users/[userId]/UserPage')).UserPage,
}));
const TeamSettingsPage = lazy(async () => ({
  default: (await import('./settings/teams/[teamId]/TeamSettingsPage')).TeamSettingsPage,
}));
const WebsiteSettingsPage = lazy(async () => ({
  default: (await import('./settings/websites/[websiteId]/WebsiteSettingsPage'))
    .WebsiteSettingsPage,
}));
const SessionProfile = lazy(async () => ({
  default: (await import('./websites/[websiteId]/sessions/SessionProfile')).SessionProfile,
}));
const ErrorIssuePage = lazy(async () => ({
  default: (await import('./websites/[websiteId]/errors/[issueId]/ErrorIssuePage')).ErrorIssuePage,
}));
const ReplayPlayback = lazy(async () => ({
  default: (await import('./websites/[websiteId]/replays/[replayId]/ReplayPlayback'))
    .ReplayPlayback,
}));
const LinkEditPage = lazy(async () => ({
  default: (await import('./links/[linkId]/edit/LinkEditPage')).LinkEditPage,
}));
const PixelEditPage = lazy(async () => ({
  default: (await import('./pixels/[pixelId]/edit/PixelEditPage')).PixelEditPage,
}));
const BoardDesignPage = lazy(async () => ({
  default: (await import('./boards/[boardId]/BoardEditPage')).BoardDesignPage,
}));
const BoardEditPage = lazy(async () => ({
  default: (await import('./boards/[boardId]/edit/BoardEditPage')).BoardEditPage,
}));
const TestConsolePage = lazy(async () => ({
  default: (await import('./console/[websiteId]/TestConsolePage')).TestConsolePage,
}));

const WEBSITE_PAGES: Record<string, ComponentType<{ websiteId: string }>> = {
  '': PropertyHome,
  ...sharedReports,
  settings: lazy(async () => ({
    default: (await import('./websites/[websiteId]/settings/SettingsPage')).SettingsPage,
  })),
  segments: lazy(async () => ({
    default: (await import('./websites/[websiteId]/segments/SegmentsPage')).SegmentsPage,
  })),
  cohorts: lazy(async () => ({
    default: (await import('./websites/[websiteId]/cohorts/CohortsPage')).CohortsPage,
  })),
  errors: lazy(async () => ({
    default: (await import('./websites/[websiteId]/errors/ErrorsPage')).ErrorsPage,
  })),
  replays: lazy(async () => ({
    default: (await import('./websites/[websiteId]/replays/ReplaysPage')).ReplaysPage,
  })),
  heatmaps: lazy(async () => ({
    default: (await import('./websites/[websiteId]/(reports)/heatmaps/HeatmapsPage')).HeatmapsPage,
  })),
  'google-ads': lazy(async () => ({
    default: (await import('./websites/[websiteId]/google-ads/GoogleAdsPage')).GoogleAdsPage,
  })),
  'search-console': lazy(async () => ({
    default: (await import('./websites/[websiteId]/search-console/SearchConsolePage'))
      .SearchConsolePage,
  })),
};

// Only the prerendered websites shell dispatches by URL. Next-rendered pages keep their layouts and modal slots.
export function SpaRouteView({ children }: { children: ReactNode }) {
  const registerSpaShell = useContext(SpaNavigationRegisterContext);

  useEffect(() => registerSpaShell?.(), [registerSpaShell]);

  return (
    <SpaNavigationContext.Provider value={true}>
      <Suspense fallback={<PageLoading />}>
        <RouteView>{children}</RouteView>
      </Suspense>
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
        <Suspense fallback={<PageLoading />}>{page}</Suspense>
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
    return <Page boardId={board[1]} />;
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
