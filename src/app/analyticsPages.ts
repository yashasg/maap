import { type ComponentType, lazy } from 'react';

function report(load: () => Promise<{ default: ComponentType<{ websiteId: string }> }>) {
  let request: ReturnType<typeof load>;
  const preload = () => (request ??= load());
  return Object.assign(lazy(preload), { preload });
}

export const BoardViewPage = lazy(async () => ({
  default: (await import('./(main)/boards/[boardId]/BoardViewPage')).BoardViewPage,
}));
export const LinkPage = lazy(async () => ({
  default: (await import('./(main)/links/[linkId]/LinkPage')).LinkPage,
}));
export const PixelPage = lazy(async () => ({
  default: (await import('./(main)/pixels/[pixelId]/PixelPage')).PixelPage,
}));
export const WebsitePage = report(async () => ({
  default: (await import('./(main)/websites/[websiteId]/WebsitePage')).WebsitePage,
}));

// Only reports available in both the signed-in and public dispatchers belong here.
export const sharedReports = {
  events: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/events/EventsPage')).EventsPage,
  })),
  sessions: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/sessions/SessionsPage')).SessionsPage,
  })),
  realtime: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/realtime/RealtimePage')).RealtimePage,
  })),
  performance: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/performance/PerformancePage'))
      .PerformancePage,
  })),
  compare: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/compare/ComparePage')).ComparePage,
  })),
  breakdown: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/breakdown/BreakdownPage'))
      .BreakdownPage,
  })),
  goals: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/goals/GoalsPage')).GoalsPage,
  })),
  funnels: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/funnels/FunnelsPage'))
      .FunnelsPage,
  })),
  journeys: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/journeys/JourneysPage'))
      .JourneysPage,
  })),
  retention: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/retention/RetentionPage'))
      .RetentionPage,
  })),
  utm: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/utm/UTMPage')).UTMPage,
  })),
  revenue: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/revenue/RevenuePage'))
      .RevenuePage,
  })),
  attribution: report(async () => ({
    default: (await import('./(main)/websites/[websiteId]/(reports)/attribution/AttributionPage'))
      .AttributionPage,
  })),
};
