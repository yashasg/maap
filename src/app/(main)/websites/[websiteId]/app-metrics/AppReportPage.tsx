'use client';
import { type ComponentType, lazy, Suspense } from 'react';
import { WebsitePage } from '@/app/analyticsPages';
import NotFound from '@/app/not-found';
import { useWebsite } from '@/components/hooks';
import { AppReportControls } from './AppReportControls';
import { AppReportHeader } from './AppReportHeader';
import { AppReportNav } from './AppReportNav';
import { useOverview } from './overview/useOverview';
import { OverviewSkeleton, ReportSkeleton } from './ReportSkeleton';
import { isNativeApp } from './report-layout';
import type { AppReport } from './sections';

const OverviewScreen = lazy(() => import('./overview/Screen'));
const screens = {
  overview: OverviewPage,
  acquisition: lazy(() => import('./acquisition/Screen')),
  activation: lazy(() => import('./activation/Screen')),
  retention: lazy(() => import('./retention/Screen')),
  revenue: lazy(() => import('./revenue/Screen')),
  devices: lazy(() => import('./devices/Screen')),
  versions: lazy(() => import('./versions/Screen')),
  errors: lazy(() => import('./errors/Screen')),
  localization: lazy(() => import('./localization/Screen')),
  accessibility: lazy(() => import('./accessibility/Screen')),
  'recent-events': lazy(() => import('./recent-events/Screen')),
  'event-types': lazy(() => import('./event-types/Screen')),
  parameters: lazy(() => import('./parameters/Screen')),
  playground: lazy(() => import('./playground/Screen')),
  dashboards: lazy(() => import('./dashboards/Screen')),
  notebooks: lazy(() => import('./notebooks/Screen')),
  settings: lazy(() => import('./settings/Screen')),
  setup: lazy(() => import('./setup/Screen')),
} satisfies Record<AppReport, ComponentType<{ websiteId: string }>>;

export function PropertyHome({ websiteId }: { websiteId: string }) {
  const { domain } = useWebsite();
  return isNativeApp(domain) ? (
    <AppReportPage websiteId={websiteId} screen="overview" />
  ) : (
    <WebsitePage websiteId={websiteId} />
  );
}

export function AppReportPage({ websiteId, screen }: { websiteId: string; screen: AppReport }) {
  const { domain, name } = useWebsite();
  if (!isNativeApp(domain)) return <NotFound />;
  const Screen = screens[screen];
  const showSummary = screen !== 'overview';
  return (
    <AppReportNav
      header={
        <AppReportHeader
          websiteId={websiteId}
          name={name}
          summaryOnly={showSummary}
          showSummary={showSummary}
        />
      }
      websiteId={websiteId}
      screen={screen}
      controls={
        !['overview', 'setup', 'settings'].includes(screen) && (
          <AppReportControls websiteId={websiteId} />
        )
      }
    >
      <Suspense key={`${websiteId}:${screen}`} fallback={<ReportSkeleton screen={screen} />}>
        <Screen websiteId={websiteId} />
      </Suspense>
    </AppReportNav>
  );
}

function OverviewPage({ websiteId }: { websiteId: string }) {
  const report = useOverview(websiteId);
  return (
    <>
      <AppReportControls
        websiteId={websiteId}
        compareToggle
        refresh={report.refresh}
        refreshing={report.refreshing}
      />
      <Suspense fallback={<OverviewSkeleton comparing={report.isComparing} />}>
        <OverviewScreen websiteId={websiteId} report={report} />
      </Suspense>
    </>
  );
}
