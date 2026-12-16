import { eventTabs, getEventsTab } from './(main)/websites/[websiteId]/events/eventTabs';
import { clientComponent } from './clientComponent';

export const BoardViewPage = clientComponent(
  async () => (await import('./(main)/boards/[boardId]/BoardViewPage')).BoardViewPage,
);
export const LinkPage = clientComponent(
  async () => (await import('./(main)/links/[linkId]/LinkPage')).LinkPage,
);
export const PixelPage = clientComponent(
  async () => (await import('./(main)/pixels/[pixelId]/PixelPage')).PixelPage,
);
export const WebsitePage = clientComponent(
  async () => (await import('./(main)/websites/[websiteId]/WebsitePage')).WebsitePage,
);

// Only reports available in both the signed-in and public dispatchers belong here.
export const sharedReports = {
  events: clientComponent(async () => {
    // Start only the selected tab alongside the permitted page, without blocking its queries.
    eventTabs[getEventsTab()]
      .preload()
      .catch(error => console.error('Unable to load Events tab', error));
    return (await import('./(main)/websites/[websiteId]/events/EventsPage')).EventsPage;
  }),
  sessions: clientComponent(
    async () => (await import('./(main)/websites/[websiteId]/sessions/SessionsPage')).SessionsPage,
  ),
  realtime: clientComponent(
    async () => (await import('./(main)/websites/[websiteId]/realtime/RealtimePage')).RealtimePage,
  ),
  performance: clientComponent(
    async () =>
      (await import('./(main)/websites/[websiteId]/(reports)/performance/PerformancePage'))
        .PerformancePage,
  ),
  compare: clientComponent(
    async () => (await import('./(main)/websites/[websiteId]/compare/ComparePage')).ComparePage,
  ),
  breakdown: clientComponent(
    async () =>
      (await import('./(main)/websites/[websiteId]/(reports)/breakdown/BreakdownPage'))
        .BreakdownPage,
  ),
  goals: clientComponent(
    async () => (await import('./(main)/websites/[websiteId]/(reports)/goals/GoalsPage')).GoalsPage,
  ),
  funnels: clientComponent(
    async () =>
      (await import('./(main)/websites/[websiteId]/(reports)/funnels/FunnelsPage')).FunnelsPage,
  ),
  journeys: clientComponent(
    async () =>
      (await import('./(main)/websites/[websiteId]/(reports)/journeys/JourneysPage')).JourneysPage,
  ),
  retention: clientComponent(
    async () =>
      (await import('./(main)/websites/[websiteId]/(reports)/retention/RetentionPage'))
        .RetentionPage,
  ),
  utm: clientComponent(
    async () => (await import('./(main)/websites/[websiteId]/(reports)/utm/UTMPage')).UTMPage,
  ),
  revenue: clientComponent(
    async () =>
      (await import('./(main)/websites/[websiteId]/(reports)/revenue/RevenuePage')).RevenuePage,
  ),
  attribution: clientComponent(
    async () =>
      (await import('./(main)/websites/[websiteId]/(reports)/attribution/AttributionPage'))
        .AttributionPage,
  ),
};
