import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { formatWebsiteScope, WebsiteHeader } from './WebsiteHeader';
import { WebsiteMetricsBar } from './WebsiteMetricsBar';
import { WebsitePage } from './WebsitePage';
import { WebsitePanels } from './WebsitePanels';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  website: { id: 'site-1', name: 'Acme Docs', domain: 'docs.acme.test' },
  pathname: '/websites/site-1',
  query: {} as Record<string, string>,
  isAllTime: false,
  hasComparison: true,
  filters: [] as Array<{ type: string; value: string; label?: string }>,
  stats: {
    visitors: 120,
    visits: 150,
    pageviews: 430,
    bounces: 30,
    totaltime: 9000,
    comparison: {
      visitors: 100,
      visits: 125,
      pageviews: 380,
      bounces: 25,
      totaltime: 7500,
    },
  },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWebsite: () => mocks.website,
  useLocale: () => ({ locale: 'en-US' }),
  useTimezone: () => ({ timezone: 'UTC', fromUtc: (d: Date) => d, toUtc: (d: Date) => d }),
  useMobile: () => ({ isMobile: false }),
  useNavigation: () => ({
    pathname: mocks.pathname,
    query: mocks.query,
    router: { push: mocks.push },
    renderUrl: (url: string) => url,
    updateParams: (params: Record<string, unknown>) => params,
  }),
  useDateRange: () => ({
    isAllTime: mocks.isAllTime,
    hasComparison: mocks.hasComparison,
    dateRange: {
      startDate: new Date(2026, 11, 1),
      endDate: new Date(2026, 11, 11),
      unit: 'day',
      value: '30day',
    },
    dateCompare: {
      startDate: new Date(2026, 10, 20),
      endDate: new Date(2026, 10, 30),
      compare: 'prev',
    },
  }),
  useFilters: () => ({
    filters: mocks.filters,
    sessionPropertyFilters: [],
    eventPropertyFilters: [],
  }),
}));

vi.mock('@/components/hooks/queries/useWebsiteStatsQuery', () => ({
  useWebsiteStatsQuery: () => ({
    data: mocks.stats,
    isLoading: false,
    isFetching: false,
    error: null,
  }),
}));

vi.mock('@/components/metrics/ActiveUsers', () => ({
  ActiveUsers: () => null,
}));

vi.mock('./WebsiteControls', () => ({
  WebsiteControls: () => <div data-testid="controls" />,
}));

vi.mock('./WebsiteChart', () => ({
  WebsiteChart: () => <div data-testid="chart" />,
}));

vi.mock('./ExpandedViewModal', () => ({
  ExpandedViewModal: () => null,
}));

vi.mock('./annotations/AnnotationsButton', () => ({
  AnnotationsButton: () => null,
}));

vi.mock('./annotations/AnnotationsModal', () => ({
  AnnotationsModal: () => null,
}));

vi.mock('@/components/input/UnitFilter', () => ({
  UnitFilter: () => null,
}));

vi.mock('@/components/metrics/MetricsTable', () => ({
  MetricsTable: ({ type }: { type: string }) => <div data-testid={`table-${type}`} />,
}));

vi.mock('@/components/metrics/WorldMap', () => ({
  WorldMap: () => <div data-testid="world-map" />,
}));

vi.mock('@/components/metrics/WeeklyTraffic', () => ({
  WeeklyTraffic: () => <div data-testid="weekly-traffic" />,
}));

test('switching off shared Test Mode drops the legacy test tag without changing other filters', async () => {
  mocks.query = { tag: 'eq.test' };
  const { user, getByRole } = render(<WebsiteHeader allowLink={false} />);
  const toggle = getByRole('switch', { name: 'Test Mode' });
  expect(toggle).toBeChecked();
  await user.click(toggle);
  expect(mocks.push).toHaveBeenCalledExactlyOnceWith({ testMode: undefined, tag: undefined });
});

beforeEach(() => {
  mocks.website = { id: 'site-1', name: 'Acme Docs', domain: 'docs.acme.test' };
  mocks.pathname = '/websites/site-1';
  mocks.query = {};
  mocks.isAllTime = false;
  mocks.hasComparison = true;
  mocks.filters = [];
  mocks.stats = {
    visitors: 120,
    visits: 150,
    pageviews: 430,
    bounces: 30,
    totaltime: 9000,
    comparison: {
      visitors: 100,
      visits: 125,
      pageviews: 380,
      bounces: 25,
      totaltime: 7500,
    },
  };
});

describe('formatWebsiteScope', () => {
  test('includes property, date span, comparison window, and unfiltered audience', () => {
    const text = formatWebsiteScope({
      name: 'Acme Docs',
      domain: 'docs.acme.test',
      startDate: new Date(2026, 11, 1),
      endDate: new Date(2026, 11, 11),
      compareStartDate: new Date(2026, 10, 20),
      compareEndDate: new Date(2026, 10, 30),
      hasComparison: true,
      locale: 'en-US',
    });

    expect(text).toBe(
      'Acme Docs (docs.acme.test) · Dec 1 – Dec 11, 2026 · compared with Nov 20 – Nov 30, 2026 · All visitors',
    );
  });

  test('names active filters and test mode explicitly and omits comparison for all-time', () => {
    const text = formatWebsiteScope({
      name: 'Acme Docs',
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 11),
      isAllTime: true,
      hasComparison: true,
      isTestMode: true,
      filterLabels: ['Country', 'Path'],
      locale: 'en-US',
    });

    expect(text).toBe(
      'Acme Docs · All time · Test traffic only · 2 filters active (Country, Path)',
    );
  });
});

describe('Website overview parity', () => {
  test('WebsiteHeader shows data scope summary for website views', () => {
    mocks.filters = [{ type: 'country', value: 'US', label: 'Country' }];
    const { getByText } = render(<WebsiteHeader />);

    expect(
      getByText(
        'docs.acme.test · Dec 1 – Dec 11, 2026 · compared with Nov 20 – Nov 30, 2026 · 1 filter active (Country)',
      ),
    ).toBeTruthy();
  });

  test('WebsiteMetricsBar pairs headline counts with plain-language units and handles zero visits', () => {
    mocks.stats = {
      visitors: 0,
      visits: 0,
      pageviews: 0,
      bounces: 0,
      totaltime: 0,
      comparison: { visitors: 0, visits: 0, pageviews: 0, bounces: 0, totaltime: 0 },
    };

    const { getByText, queryByText } = render(<WebsiteMetricsBar websiteId="site-1" />);

    expect(getByText('Unique people')).toBeTruthy();
    expect(getByText('Sessions started')).toBeTruthy();
    expect(getByText('Pageviews loaded')).toBeTruthy();
    expect(getByText('Single-page visits')).toBeTruthy();
    expect(getByText('Average time per visit')).toBeTruthy();
    expect(queryByText(/NaN/)).toBeNull();
  });

  test('WebsitePage renders explicit data scope, ship section, and chart context', () => {
    const { getByRole, getByText } = render(<WebsitePage websiteId="site-1" />);

    expect(getByRole('status').textContent).toContain('Showing Acme Docs (docs.acme.test)');
    expect(getByRole('heading', { name: 'What changed' })).toBeTruthy();
    expect(getByRole('heading', { name: 'Traffic over time' })).toBeTruthy();
    expect(
      getByText(
        'Unique people (visitors) and pageviews loaded per day — click any bar to zoom in.',
      ),
    ).toBeTruthy();
  });

  test('WebsitePanels groups breakdowns with plain-language Plan and Build framing', () => {
    const { getByRole, getAllByText } = render(<WebsitePanels websiteId="site-1" />);

    expect(getByRole('heading', { name: 'Where people go and how they arrive' })).toBeTruthy();
    expect(getByRole('heading', { name: 'Devices, browsers, and locations' })).toBeTruthy();
    expect(getAllByText(/Counts show unique people \(visitors\)\./)).toHaveLength(2);
  });
});
