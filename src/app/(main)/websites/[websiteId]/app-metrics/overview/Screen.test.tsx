import { colorManipulator, ThemeContext } from '@grafana/data';
import { act, fireEvent } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { themes } from '@/app/GrafanaTheme';
import { SpaNavigationContext } from '@/components/hooks/useNavigation';
import { getTestRouter, setTestUrl } from '@/test/navigation';
import { render, screen, within } from '@/test/render';
import ar from '../../../../../../../public/intl/messages/ar-SA.json';
import de from '../../../../../../../public/intl/messages/de-DE.json';
import { AppReportControls } from '../AppReportControls';
import Screen from './Screen';
import { useOverview } from './useOverview';

function OverviewScreen({ websiteId }: { websiteId: string }) {
  const report = useOverview(websiteId);
  return (
    <>
      <AppReportControls
        websiteId={websiteId}
        compareToggle
        refresh={report.refresh}
        refreshing={report.refreshing}
      />
      <Screen websiteId={websiteId} report={report} />
    </>
  );
}

const refetch = vi.fn();
const refetchSettings = vi.fn();
const refetchAnnotations = vi.fn();
const overviewState = vi.hoisted(() => ({
  hasData: true,
  empty: false,
  eventsOnly: false,
  error: null as Error | null,
  compareError: null as Error | null,
  annotationError: null as Error | null,
  days: undefined as Array<{ x: string; y: number }> | undefined,
  compareDays: undefined as Array<{ x: string; y: number }> | undefined,
  isLoading: false,
  isFetching: false,
  annotations: [] as Array<{ id: string; date: string; note: string }>,
}));
const settings = vi.hoisted(() => ({
  overviewLayout: 'application' as 'application' | 'website',
  colorScheme: 'default' as 'default' | 'vibrant' | 'high-contrast' | 'emo',
  isLoading: false,
  isFetching: false,
  hasData: true,
  error: null as Error | null,
}));

vi.mock('@/components/hooks/queries/useAppSettingsQuery', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/components/hooks/queries/useAppSettingsQuery')>();
  return {
    ...actual,
    useAppSettingsQuery: () => ({
      data: settings.hasData
        ? {
            websiteId: 'website-1',
            canWrite: true,
            revenueDisplayMode: 'none',
            overviewLayout: settings.overviewLayout,
            colorScheme: settings.colorScheme,
          }
        : undefined,
      error: settings.error,
      isLoading: settings.isLoading,
      isFetching: settings.isFetching,
      refetch: refetchSettings,
    }),
  };
});

vi.mock('@/components/hooks/queries/useWebsiteAnnotationsQuery', () => ({
  useWebsiteAnnotationsQuery: () => ({
    data: { data: overviewState.annotations },
    error: overviewState.annotationError,
    refetch: refetchAnnotations,
    isLoading: false,
    isFetching: false,
  }),
}));

vi.mock('@/components/hooks/queries/useAnalyticsQuery', () => ({
  useAnalyticsQuery: (
    _path: string,
    params: { startDate?: Date; endDate?: Date; comparison?: string },
    options?: { enabled?: boolean },
  ) => {
    if (options?.enabled === false) {
      return { data: undefined, error: null, isLoading: false, isFetching: false, refetch };
    }
    if (params.comparison === 'true' && params.startDate && params.endDate) {
      return {
        data: overviewState.hasData
          ? {
              identity: 'clientUser',
              range: {
                startAt: '2026-11-15T00:00:00.000Z',
                endAt: '2026-11-17T23:59:59.999Z',
                timezone: 'America/Los_Angeles',
              },
              summary: {
                users: 2,
                usersLastHour: 0,
                events: 8,
                errors: null,
                mostUsedSdk: 'TelemetryDeckSwift',
              },
              dailyUsers: overviewState.compareDays ?? [
                { x: '2026-11-15', y: 1 },
                { x: '2026-11-16', y: 1 },
                { x: '2026-11-17', y: 2 },
              ],
              retention: [
                { day: 1, eligibleUsers: 1, returningUsers: 0, percentage: 0 },
                { day: 7, eligibleUsers: 0, returningUsers: 0, percentage: null },
                { day: 14, eligibleUsers: 0, returningUsers: 0, percentage: null },
              ],
              dimensions: {
                sdkName: [{ value: 'TelemetryDeckSwift', users: 2 }],
                sdkVersion: [{ value: '2.5.0', users: 2 }],
                appVersion: [{ value: '1.9.0', users: 2 }],
                buildNumber: [{ value: '190', users: 2 }],
                systemVersion: [{ value: 'iOS 18.3.2', users: 2 }],
              },
            }
          : undefined,
        error: overviewState.compareError,
        isLoading: false,
        isFetching: false,
        refetch,
      };
    }
    if (overviewState.empty) {
      return {
        data: {
          identity: 'clientUser',
          range: {
            startAt: '2026-11-18T00:00:00.000Z',
            endAt: '2026-11-20T23:59:59.999Z',
            timezone: 'America/Los_Angeles',
          },
          summary: {
            users: 0,
            usersLastHour: 0,
            events: overviewState.eventsOnly ? 10 : 0,
            errors: null,
            mostUsedSdk: null,
          },
          dailyUsers: [
            { x: '2026-11-18', y: 0 },
            { x: '2026-11-19', y: 0 },
            { x: '2026-11-20', y: 0 },
          ],
          retention: [
            { day: 1, eligibleUsers: 0, returningUsers: 0, percentage: null },
            { day: 7, eligibleUsers: 0, returningUsers: 0, percentage: null },
            { day: 14, eligibleUsers: 0, returningUsers: 0, percentage: null },
          ],
          dimensions: {
            sdkName: [],
            sdkVersion: [],
            appVersion: [],
            buildNumber: [],
            systemVersion: [],
          },
        },
        error: null,
        isLoading: false,
        isFetching: false,
        refetch,
      };
    }
    return {
      data: overviewState.hasData
        ? {
            identity: 'clientUser',
            range: {
              startAt: '2026-11-18T00:00:00.000Z',
              endAt: '2026-11-20T23:59:59.999Z',
              timezone: 'America/Los_Angeles',
            },
            summary: {
              users: 3,
              usersLastHour: 1,
              events: 11,
              errors: null,
              mostUsedSdk: 'TelemetryDeckSwift',
            },
            dailyUsers: overviewState.days ?? [
              { x: '2026-11-18', y: 1 },
              { x: '2026-11-19', y: 2 },
              { x: '2026-11-20', y: 2 },
            ],
            retention: [
              { day: 1, eligibleUsers: 2, returningUsers: 1, percentage: 50 },
              { day: 7, eligibleUsers: 0, returningUsers: 0, percentage: null },
              { day: 14, eligibleUsers: 0, returningUsers: 0, percentage: null },
            ],
            dimensions: {
              sdkName: [{ value: 'TelemetryDeckSwift', users: 3 }],
              sdkVersion: [{ value: '2.5.0', users: 3 }],
              appVersion: [
                { value: '2.0.0', users: 2 },
                { value: '1.9.0', users: 1 },
              ],
              buildNumber: [
                { value: '200', users: 2 },
                { value: '190', users: 1 },
              ],
              systemVersion: [
                { value: 'iOS 18.4.1', users: 2 },
                { value: 'iOS 18.3.2', users: 1 },
              ],
            },
          }
        : undefined,
      error: overviewState.error,
      isLoading: overviewState.isLoading,
      isFetching: overviewState.isFetching,
      refetch,
    };
  },
}));

beforeEach(() => {
  window.localStorage.clear();
  refetch.mockClear();
  refetchSettings.mockClear();
  refetchAnnotations.mockClear();
  overviewState.hasData = true;
  overviewState.empty = false;
  overviewState.eventsOnly = false;
  overviewState.error = null;
  overviewState.compareError = null;
  overviewState.annotationError = null;
  overviewState.days = undefined;
  overviewState.compareDays = undefined;
  overviewState.isLoading = false;
  overviewState.isFetching = false;
  overviewState.annotations = [];
  settings.overviewLayout = 'application';
  settings.colorScheme = 'default';
  settings.isLoading = false;
  settings.isFetching = false;
  settings.hasData = true;
  settings.error = null;
});

test('reserves the five stats above the chart while a comparison loads', () => {
  overviewState.hasData = false;
  overviewState.isLoading = true;
  const { container, rerender } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });
  const skeleton = container.querySelector('[data-report-skeleton="overview"]');
  expect(skeleton).toHaveAttribute('data-comparing', 'true');
  expect(skeleton.firstElementChild.children).toHaveLength(5);
  overviewState.hasData = true;
  overviewState.isLoading = false;
  rerender(<OverviewScreen websiteId="website-1" />);
  expect(skeleton).not.toBeInTheDocument();
  const stats = screen.getByText('Total app identities').parentElement.parentElement;
  expect(stats.children).toHaveLength(5);
  expect(stats.nextElementSibling).toContainElement(screen.getByRole('listbox'));
});

test('renders standardized app-identity metrics, events definition, cohort counts, and version units', () => {
  render(<OverviewScreen websiteId="website-1" />);

  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();
  expect(screen.getByText('App identities in the last hour')).toBeInTheDocument();
  expect(screen.getByText('Not available')).toBeVisible();
  expect(screen.getByText('TelemetryDeckSwift')).toBeVisible();
  expect(
    screen.getByText('All SDK signals (lifecycle, custom, and error) in selected range'),
  ).toBeInTheDocument();
  expect(screen.getByText('1 of 2 identities returned · 50.0%')).toBeInTheDocument();
  expect(screen.getAllByText('0 eligible identities · —')).toHaveLength(2);
  expect(screen.getByText('2 app identities · 66.7% of selected range')).toBeInTheDocument();
  expect(screen.getByText('1 app identity · 33.3% of selected range')).toBeInTheDocument();
  expect(screen.getAllByText('Release data')).toHaveLength(5);
  expect(screen.queryByText(/^Sessions$/)).not.toBeInTheDocument();
});

test.each([
  [
    'de-DE',
    de,
    'Übersicht',
    'App-Identitäten insgesamt',
    'Täglich aktive App-Identitäten',
    '1 App-Identität',
    '2 App-Identitäten',
    '66,7',
    'Versionen prüfen',
  ],
  [
    'ar-SA',
    ar,
    'نظرة عامة',
    'إجمالي هويات التطبيق',
    'هويات التطبيق النشطة يوميًا',
    'هوية تطبيق واحدة (١)',
    'هويتا تطبيق (٢)',
    '٦٦٫٧',
    'فحص الإصدارات',
  ],
] as const)(
  'localizes %s definitions, chart counts, comparison, and investigation links',
  (locale, messages, overview, total, daily, one, two, share, versions) => {
    render(<OverviewScreen websiteId="website-1" />, {
      locale,
      messages,
      route: '/websites/website-1?date=7day&testMode=true&compare=prev',
    });
    const report = screen.getByRole('region', { name: overview });
    expect(report).toHaveAttribute('data-scope', 'test');
    expect(report).not.toHaveTextContent(
      /App identities|selected range|previous period|eligible identities|release caused|app version |Test Mode/i,
    );
    expect(screen.getByText(total).parentElement).toHaveTextContent('clientUser');
    expect(screen.getByText('TelemetryDeckSwift')).toBeVisible();
    const chart = within(screen.getByRole('listbox', { name: daily }));
    const points = chart.getAllByRole('option');
    expect(points[0].getAttribute('aria-label')).toContain(one);
    expect(points[1].getAttribute('aria-label')).toContain(two);
    const link = screen.getByRole('link', { name: versions });
    expect(link.parentElement).toHaveTextContent(share);
    expect(link.parentElement).toHaveTextContent('2.0.0');
    expect(link).toHaveAttribute(
      'href',
      '/websites/website-1/app-reports/versions?date=7day&testMode=true&compare=prev',
    );
  },
);

test('marks English Overview fallback passages for speech in untranslated locales', () => {
  render(<OverviewScreen websiteId="website-1" />, { locale: 'fr-FR' });
  expect(screen.getByText(/New app identities returning/).closest('[lang]')).toHaveAttribute(
    'lang',
    'en',
  );
});

test('repeats Test data scope badge in every chart and card header when Test Mode is active', () => {
  render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?testMode=true',
  });

  expect(screen.getByRole('region', { name: 'Overview' })).toHaveAttribute('data-scope', 'test');
  expect(screen.getAllByText('Test data')).toHaveLength(5);
});

test('switches app and system version groupings without changing identity totals', async () => {
  const { user } = render(<OverviewScreen websiteId="website-1" />);

  await user.click(screen.getByRole('button', { name: 'Builds' }));
  expect(screen.getByRole('button', { name: 'Builds', pressed: true })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Versions', pressed: false })).toBeVisible();
  expect(screen.getByText('200')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Minor' }));
  expect(screen.getByText('iOS 18.4')).toBeInTheDocument();
  expect(screen.getByText('iOS 18.3')).toBeInTheDocument();
  expect(screen.getAllByText('3')).not.toHaveLength(0);
});

test('uses a single focusable chart container with keyboard arrow navigation and a data table alternative', async () => {
  const { container, user } = render(<OverviewScreen websiteId="website-1" />);
  const svg = container.querySelector('svg[preserveAspectRatio="none"]');
  expect(svg).toBeInTheDocument();
  expect(svg?.querySelector('text')).toBeNull();
  expect(svg?.querySelector('circle')).toBeNull();

  const chart = screen.getByRole('listbox', { name: 'Daily active app identities' });
  expect(within(chart).queryAllByRole('button')).toHaveLength(0);
  expect(within(chart).getAllByRole('option')).toHaveLength(3);

  act(() => {
    chart.focus();
  });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('status')).toHaveTextContent('Nov 19: 2 app identities');
  await user.keyboard('{End}');
  expect(screen.getByRole('status')).toHaveTextContent('Nov 20: 2 app identities');
  await user.keyboard('{Home}');
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');

  // Verify chart-level nearest-point pointer selection (F15).
  vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 200,
    height: 184,
    right: 200,
    bottom: 184,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  fireEvent.pointerMove(chart, { clientX: 195 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 20: 2 app identities');

  await user.click(screen.getByText('View daily data table'));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Nov 18')).toBeVisible();
  expect(within(table).getByText('Nov 20')).toBeVisible();
});

test('panel menu opens a larger view and an on-demand inspector with the original annotations', async () => {
  overviewState.annotations = [{ id: 'x', date: '2026-11-18T18:00:00Z', note: 'Release' }];
  const { user } = render(<OverviewScreen websiteId="aaaa" />);
  expect(screen.queryByRole('table', { hidden: true })).not.toBeInTheDocument();
  const menu = screen.getByRole('button', { name: 'Panel actions' });
  menu.focus();
  await user.keyboard('{Enter}');
  await user.click(screen.getByRole('menuitem', { name: 'View' }));
  const view = screen.getByRole('dialog', { name: 'Daily Active App Identities' });
  expect(within(view).getByRole('listbox')).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(menu).toHaveFocus();
  await user.click(menu);
  await user.click(screen.getByRole('menuitem', { name: 'Inspect data' }));
  const inspector = screen.getByRole('dialog', { name: 'Inspect data' });
  expect(within(inspector).getByRole('cell', { name: 'Release' })).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('table', { hidden: true })).not.toBeInTheDocument();
  expect(refetch).not.toHaveBeenCalled();
});

test('legend toggles change the plot and readout, never the report scope or inspection data', async () => {
  overviewState.compareDays = [
    { x: '2026-11-15', y: 0 },
    { x: '2026-11-17', y: 5 },
  ];
  const { user } = render(<OverviewScreen websiteId="aaaa" />, {
    route: '/websites/aaaa?date=7day&compare=prev',
  });
  const chart = screen.getByRole('listbox');
  const legend = within(screen.getByRole('group', { name: 'Chart series' }));
  const comparison = legend.getByRole('button', { name: /Previous period/ });
  const current = legend.getByRole('button', { name: 'Nov 18 – Nov 20' });
  await user.click(comparison);
  expect(comparison).toHaveAttribute('aria-pressed', 'false');
  expect(within(chart).getAllByRole('option')[0]).toHaveAccessibleName('Nov 18: 1 app identity');
  await user.click(current);
  expect(current).toHaveAttribute('aria-pressed', 'false');
  expect(comparison).toHaveAttribute('aria-pressed', 'true');
  expect(within(chart).getAllByRole('option')[0]).toHaveAccessibleName('Nov 15: 0 app identities');
  await user.click(screen.getByText('View daily data table'));
  const rows = within(screen.getByRole('table')).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Nov 15: 0');
  expect(rows[2]).toHaveTextContent('—');
  expect(rows[3]).toHaveTextContent('Nov 17: 5');
  expect(getTestRouter().push).not.toHaveBeenCalled();
  expect(refetch).not.toHaveBeenCalled();
});

test.each(['before', 'during', 'after'])(
  'keeps comparison when the router catches up %s keyboard zoom',
  async timing => {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    overviewState.days = [18, 19, 20, 21].map(day => ({ x: `2026-11-${day}`, y: day }));
    const dashboard = () => (
      <SpaNavigationContext.Provider value>
        <OverviewScreen websiteId={id} />
      </SpaNavigationContext.Provider>
    );
    const { user, rerender } = render(dashboard(), {
      route: `/websites/${id}/app-reports/overview?testMode=true`,
    });
    await user.click(screen.getByRole('button', { name: 'Panel actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Inspect data' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    expect(location.search).toBe('?testMode=true&compare=prev');

    // SPA history changes synchronously; Next may publish the new search params later.
    const publish = () => {
      setTestUrl(location.href);
      rerender(dashboard());
      expect(screen.getByRole('button', { name: /Previous period\)/ })).toBeVisible();
    };
    if (timing === 'before') publish();
    act(() => screen.getByRole('listbox').focus());
    await user.keyboard('{Home}{Shift>}{ArrowRight}{ArrowRight}{/Shift}');
    if (timing === 'during') publish();
    await user.keyboard('{Enter}');
    expect(Object.fromEntries(new URLSearchParams(location.search))).toEqual({
      testMode: 'true',
      compare: 'prev',
      date: `range:${+new Date(2026, 10, 18)}:${+new Date(2026, 10, 21) - 1}`,
    });
  },
);

test('rapid zoom-out does not restore comparison after it was switched off', async () => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const { user } = render(
    <SpaNavigationContext.Provider value>
      <OverviewScreen websiteId={id} />
    </SpaNavigationContext.Provider>,
    { route: `/websites/${id}?date=7day&compare=yoy&testMode=true` },
  );
  await user.click(screen.getByRole('button', { name: 'Comparing' }));
  await user.click(screen.getByRole('button', { name: 'Zoom out' }));
  const params = new URLSearchParams(location.search);
  expect(params.get('date')).toMatch(/^range:/);
  expect(params.has('compare')).toBe(false);
  expect(params.get('testMode')).toBe('true');
});

test('commits only a completed horizontal range, preserving scope and wall-clock day boundaries', async () => {
  const path = '/teams/aaaa/websites/bbbb/app-reports/overview';
  const { user } = render(<OverviewScreen websiteId="bbbb" />, {
    route: `${path}?date=7day&compare=prev&testMode=true&offset=-1&unit=day&page=3&country=US`,
  });
  const chart = screen.getByRole('listbox');
  vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));
  const touch = { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 0 };
  fireEvent.pointerDown(chart, touch);
  fireEvent.pointerUp(chart, { ...touch, clientX: 0, clientY: 130 });
  fireEvent.pointerDown(chart, touch);
  fireEvent.pointerMove(chart, { ...touch, clientX: 0 });
  fireEvent.pointerCancel(chart, touch);
  fireEvent.pointerUp(chart, { ...touch, clientX: 0 });
  fireEvent.pointerDown(chart, touch);
  fireEvent.pointerMove(chart, { ...touch, clientX: 0 });
  expect(getTestRouter().push).not.toHaveBeenCalled();
  fireEvent.pointerUp(chart, { ...touch, clientX: 0 });
  const push = getTestRouter().push;
  expect(push).toHaveBeenCalledTimes(1);
  const url = new URL(push.mock.lastCall[0], location.origin);
  expect(url.pathname).toEqual(path);
  expect(Object.fromEntries(url.searchParams)).toEqual({
    date: `range:${+new Date(2026, 10, 18)}:${+new Date(2026, 10, 20) - 1}`,
    compare: 'prev',
    testMode: 'true',
    country: 'US',
  });
  act(() => chart.focus());
  await user.keyboard('{Home}{Shift>}{ArrowRight}{/Shift}');
  expect(push).toHaveBeenCalledTimes(1);
  await user.keyboard('{Enter}');
  expect(push).toHaveBeenCalledTimes(2);
  expect(push.mock.calls[1]).toEqual(push.mock.calls[0]);
});

test('never substitutes a zero or reports a change for an unavailable daily count', async () => {
  overviewState.days = [
    { x: '2026-11-18', y: Number.NaN },
    { x: '2026-11-19', y: 0 },
  ];
  const { user } = render(<OverviewScreen websiteId="aaaa" />, {
    route: '/websites/aaaa?date=7day&compare=prev',
  });
  const chart = screen.getByRole('listbox');
  act(() => chart.focus());
  expect(within(chart).getByRole('option', { selected: true })).toHaveAccessibleName(
    'Nov 18: — · Nov 15: 1 app identity',
  );
  await user.click(screen.getByText('View daily data table'));
  const rows = within(screen.getByRole('table')).getAllByRole('row');
  expect(within(rows[1]).getByRole('cell', { name: '—' })).toBeVisible();
  expect(within(rows[2]).getByRole('cell', { name: '0' })).toBeVisible();
});

test('exposes role="group" on segmented controls', () => {
  render(<OverviewScreen websiteId="website-1" />);

  expect(screen.getByRole('group', { name: 'App version grouping' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'System version grouping' })).toBeInTheDocument();
});

test('shows exact localized counts and distinct years in the readout and table', async () => {
  overviewState.days = [{ x: '2027-11-15', y: 12345 }];
  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    locale: 'de-DE',
    messages: de,
    route: '/websites/website-1?date=7day&compare=yoy',
  });
  const legend = screen.getByRole('group', { name: 'Datenreihen' });
  expect(legend).toHaveTextContent('2027');
  expect(legend).toHaveTextContent('2026');
  act(() => screen.getByRole('listbox').focus());
  expect(screen.getByRole('status')).toHaveTextContent(/2027: 12\.345 .*2026: 1/);
  await user.click(screen.getByText('Tagesdaten als Tabelle anzeigen'));
  expect(within(screen.getByRole('table')).getByText('12.345')).toBeVisible();
});

test('does not offer an empty chart or table when the daily series is missing', () => {
  overviewState.days = [];
  render(<OverviewScreen websiteId="website-1" />);
  expect(screen.getByText(/No daily data for this period/)).toBeVisible();
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(screen.getByText('Total app identities')).toBeVisible();
});

test('labels summary-only comparisons with the report range in its timezone, without a phantom series', () => {
  overviewState.days = [{ x: '2027-11-15', y: 3 }];
  overviewState.compareDays = [];
  render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=yoy',
  });

  expect(screen.getByText(/App identities moved from/)).toHaveTextContent(
    'vs Nov 14, 2026 – Nov 17, 2026.',
  );
  expect(screen.getByText(/^\+50\.0%/)).toHaveTextContent('in Nov 14, 2026 – Nov 17, 2026');
  expect(screen.getByRole('group', { name: 'Chart series' })).toHaveTextContent(/^Nov 15, 2027$/);
});

test('renders overview metrics immediately while app-settings is loading and reuses cached settings to avoid layout shift', () => {
  window.localStorage.setItem(
    'maap:app-settings:website-1',
    JSON.stringify({ overviewLayout: 'website', colorScheme: 'emo' }),
  );
  settings.isLoading = true;
  settings.isFetching = true;
  settings.hasData = false;

  render(<OverviewScreen websiteId="website-1" />);

  const overview = screen.getByRole('region', { name: 'Overview' });
  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();
  expect(overview).toHaveAttribute('data-overview-layout', 'website');
  expect(overview).not.toHaveAttribute('data-color-scheme');
});

test('surfaces a non-blocking settings failure notice with Retry while keeping Overview usable', async () => {
  settings.hasData = false;
  settings.error = new Error('Settings failed');

  const { user } = render(<OverviewScreen websiteId="website-1" />);

  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('Using default display; settings unavailable.');
  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();

  await user.click(within(notice).getByRole('button', { name: 'Retry' }));
  expect(refetchSettings).toHaveBeenCalledTimes(1);
});

test('renders an Overview-specific error recovery panel preserving scope with a working Retry action', async () => {
  overviewState.hasData = false;
  overviewState.error = new Error('Gateway timeout');

  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?testMode=true',
  });

  const alert = screen.getByRole('alert');
  expect(within(alert).getByRole('heading', { name: 'Couldn’t load Overview' })).toBeVisible();
  expect(alert).toHaveTextContent('Test data');

  await user.click(within(alert).getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

test.each(['light', 'dark'] as const)(
  'uses the %s Grafana theme for both series, ignoring legacy palettes while preserving layout',
  mode => {
    const theme = themes[mode];
    const dashboard = () => (
      <ThemeContext.Provider value={theme}>
        <OverviewScreen websiteId="website-1" />
      </ThemeContext.Provider>
    );
    const { rerender } = render(dashboard(), {
      route: '/websites/website-1?date=7day&compare=prev',
    });
    const chart = screen.getByRole('group', { name: 'Chart series' }).parentElement;
    const series = () =>
      ['current', 'comparison'].map(name => chart.style.getPropertyValue(`--series-${name}`));
    const colors = series();
    const palette = theme.visualization.palette.map(theme.visualization.getColorByName);
    expect(new Set(colors).size).toBe(2);
    for (const color of colors) {
      expect(palette).toContain(color);
      for (const surface of [theme.colors.background.primary, theme.colors.background.secondary]) {
        expect(colorManipulator.getContrastRatio(color, surface)).toBeGreaterThanOrEqual(3);
      }
    }
    settings.overviewLayout = 'website';
    settings.colorScheme = 'emo';
    rerender(dashboard());

    const overview = screen.getByRole('region', { name: 'Overview' });
    expect(overview).toHaveAttribute('data-overview-layout', 'website');
    expect(overview).not.toHaveAttribute('data-color-scheme');
    expect(series()).toEqual(colors);
    expect(screen.getByText('App identities in the last hour')).toBeInTheDocument();
    expect(screen.queryByText(/^Sessions$/)).not.toBeInTheDocument();
  },
);

test('refreshes both periods without hiding loaded results or allowing duplicate requests', async () => {
  const { user, rerender } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });
  const button = screen.getByRole('button', { name: 'Refresh overview' });
  await user.click(button);
  expect(refetch).toHaveBeenCalledTimes(2);
  overviewState.isFetching = true;
  rerender(<OverviewScreen websiteId="website-1" />);
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(button).toHaveTextContent('Refreshing…');
  expect(screen.getByRole('listbox')).toBeVisible();
  overviewState.isFetching = false;
  rerender(<OverviewScreen websiteId="website-1" />);
  expect(button).toBeEnabled();
  expect(button).toHaveTextContent(/^Refresh$/);
});

test('shows explicit period comparison labels, KPI deltas, paired chart data, and non-causality reminder', async () => {
  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev&testMode=true',
  });

  const legend = screen.getByRole('group', { name: 'Chart series' });
  expect(within(legend).getByText('Nov 18 – Nov 20')).toBeVisible();
  expect(within(legend).getByText('Nov 15 – Nov 17 (Previous period)')).toBeVisible();
  expect(screen.getByText('+50.0% (+1 vs 2 in Nov 15 – Nov 17)')).toBeInTheDocument();
  expect(screen.getByText('+37.5% (+3 vs 8 in Nov 15 – Nov 17)')).toBeInTheDocument();
  expect(
    screen.getByText(
      'A change after a release or across periods shows timing, not proof the release caused it.',
    ),
  ).toBeInTheDocument();

  const chart = screen.getByRole('listbox', { name: 'Daily active app identities' });
  act(() => {
    chart.focus();
  });
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('status')).toHaveTextContent(
    'Nov 19: 2 app identities · vs Nov 16: 1 (+1)',
  );

  await user.click(screen.getByText('View daily data table'));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Nov 16: 1')).toBeVisible();
});

test('keeps the table action usable as timeline annotations arrive independently', async () => {
  const { user, rerender } = render(<OverviewScreen websiteId="website-1" />);
  expect(screen.queryByRole('list', { name: 'Timeline markers' })).not.toBeInTheDocument();
  const action = screen.getByRole('button', { name: 'View daily data table' });
  action.focus();

  overviewState.annotations = [
    { id: 'ann-1', date: '2026-11-19T18:00:00.000Z', note: 'Shipped v2.0.0' },
  ];
  rerender(<OverviewScreen websiteId="website-1" />);
  expect(action).toHaveFocus();
  const markers = screen.getByRole('list', { name: 'Timeline markers' });
  expect(action).toAppearBefore(markers);
  expect(markers).toHaveTextContent('Nov 19 — Shipped v2.0.0');
  await user.keyboard('{Enter}');
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
  expect(within(table).getByRole('cell', { name: 'Shipped v2.0.0' })).toHaveAttribute(
    'dir',
    'auto',
  );
  expect(
    screen.getByText(
      'A change after a release or across periods shows timing, not proof the release caused it.',
    ),
  ).toBeInTheDocument();
});

test('zoom-out doubles the absolute window, retaining team, comparison and Test scope', async () => {
  const start = +new Date(2024, 1, 29);
  const end = +new Date(2024, 2, 2) - 1;
  const path = '/teams/aaaa/websites/aaaa/app-reports/overview';
  const { user } = render(<OverviewScreen websiteId="aaaa" />, {
    route: `${path}?date=range:${start}:${end}&compare=yoy&testMode=true&unit=hour&page=3`,
  });
  await user.click(screen.getByRole('button', { name: 'Zoom out' }));
  const url = new URL(getTestRouter().push.mock.lastCall[0], location.origin);
  expect(url.pathname).toEqual(path);
  expect(Object.fromEntries(url.searchParams)).toEqual({
    date: `range:${+new Date(2024, 1, 27)}:${end}`,
    compare: 'yoy',
    testMode: 'true',
  });
});

test('all-time suppresses zoom and comparison, including refresh of a latent comparison', async () => {
  const { user } = render(<OverviewScreen websiteId="aaaa" />, {
    route: '/websites/aaaa?date=range:1000:2000:all&compare=prev',
  });
  expect(screen.queryByRole('button', { name: 'Zoom out' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Comparing' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Refresh overview' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

test('toggles period comparison in AppReportControls', async () => {
  const { user, unmount } = render(<AppReportControls websiteId="website-1" compareToggle />, {
    route: '/websites/website-1?date=7day',
  });
  const compareButton = screen.getByRole('button', { name: 'Compare' });
  expect(compareButton).toHaveAttribute('aria-pressed', 'false');
  await user.click(compareButton);
  expect(getTestRouter().push).toHaveBeenLastCalledWith(
    '/websites/website-1?date=7day&compare=prev',
  );

  unmount();
  render(<AppReportControls websiteId="website-1" compareToggle />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });
  const comparingButton = screen.getByRole('button', { name: 'Comparing' });
  expect(comparingButton).toHaveAttribute('aria-pressed', 'true');
  await user.click(comparingButton);
  expect(getTestRouter().push).toHaveBeenLastCalledWith('/websites/website-1?date=7day');
});

test('renders evidence-grounded synthesis items with scoped report links and honest empty fallback', () => {
  const { unmount } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev&testMode=true',
  });

  const synthesis = screen
    .getByRole('heading', {
      name: 'What changed & next to investigate',
    })
    .closest('div')?.parentElement?.parentElement;
  expect(synthesis).not.toBeNull();
  expect(
    screen.getByText(
      /App identities moved from 2 to 3 \(\+50\.0%\) and events moved from 8 to 11 \(\+37\.5%\)/,
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/App version 2\.0\.0 accounts for 2 of 3 app identities \(66\.7%\)/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Day 1 retention is 50\.0% \(1 of 2 eligible identities returned\)/),
  ).toBeInTheDocument();

  const nav = screen.getByRole('navigation', { name: 'Next investigation reports' });
  expect(within(nav).getByRole('link', { name: 'Explore' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/recent-events?date=7day&compare=prev&testMode=true',
  );
  expect(within(nav).getByRole('link', { name: 'Metrics' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/devices?date=7day&compare=prev&testMode=true',
  );
  expect(within(nav).getByRole('link', { name: 'Customers' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/retention?date=7day&compare=prev&testMode=true',
  );
  expect(within(nav).getByRole('link', { name: 'Versions' })).toHaveAttribute(
    'href',
    '/websites/website-1/app-reports/versions?date=7day&compare=prev&testMode=true',
  );

  unmount();
  overviewState.empty = true;
  render(<OverviewScreen websiteId="website-1" />);
  expect(
    screen.getByText(
      'No app identities or events were recorded in this range. Inspect Recent Events or check SDK setup if you expected traffic.',
    ),
  ).toBeInTheDocument();
});

test('keeps a tapped day readable after touch release until dismissed', async () => {
  const { user } = render(<OverviewScreen websiteId="website-1" />);
  const plot = screen.getByRole('listbox');
  act(() => plot.focus());
  const touch = { pointerId: 1, pointerType: 'touch' };
  fireEvent.pointerDown(plot, touch);
  fireEvent.pointerUp(plot, touch);
  fireEvent.pointerLeave(plot, touch);
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('does not claim there was no traffic when events arrived without identities', () => {
  overviewState.empty = true;
  overviewState.eventsOnly = true;
  render(<OverviewScreen websiteId="website-1" />);
  expect(screen.getByText(/enough detail to summarize/)).toBeVisible();
  expect(screen.queryByText(/No app identities or events/)).not.toBeInTheDocument();
});

test('isolates active drag pointer and recovers cleanly after pointercancel and window blur', () => {
  render(<OverviewScreen websiteId="website-1" />);

  const plot = screen.getByRole('listbox', { name: 'Daily active app identities' });
  vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 200,
    height: 100,
    right: 200,
    bottom: 100,
    x: 0,
    y: 0,
    toJSON: () => {},
  });

  // Start drag with pointer 1 at the first day (x=0 -> Nov 18)
  fireEvent.pointerDown(plot, { pointerId: 1, pointerType: 'touch', clientX: 0 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');

  // Second finger touches and moves to the last day (x=200 -> Nov 20) — must be ignored
  fireEvent.pointerDown(plot, { pointerId: 2, pointerType: 'touch', clientX: 200 });
  fireEvent.pointerMove(plot, { pointerId: 2, pointerType: 'touch', clientX: 200 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 18: 1 app identity');

  // Browser cancels pointer 1 gesture -> clears selection cleanly
  fireEvent.pointerCancel(plot, { pointerId: 1, pointerType: 'touch' });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();

  // Subsequent drag works immediately without reload, and window blur clears it
  fireEvent.pointerDown(plot, { pointerId: 3, pointerType: 'touch', clientX: 200 });
  expect(screen.getByRole('status')).toHaveTextContent('Nov 20: 2 app identities');
  act(() => {
    window.dispatchEvent(new Event('blur'));
  });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('shows non-blocking retry notice when comparison query fails while primary overview loads', async () => {
  overviewState.compareError = new Error('Comparison timeout');
  const { user } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });

  expect(screen.getByRole('heading', { name: 'Daily Active App Identities' })).toBeInTheDocument();
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('Comparison period unavailable; showing selected period only.');
  expect(screen.queryByText(/App identities moved from/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Nov 15 – Nov 17/)).not.toBeInTheDocument();
  const retry = within(notice).getByRole('button', { name: 'Retry' });
  await user.click(retry);
  expect(refetch).toHaveBeenCalledTimes(1);
});

test('marks cached results as stale and restores comparisons after a successful refresh', async () => {
  overviewState.error = new Error('Offline');
  const { user, rerender } = render(<OverviewScreen websiteId="website-1" />, {
    route: '/websites/website-1?date=7day&compare=prev',
  });
  expect(screen.getByRole('status')).toHaveTextContent('Showing the last available data');
  expect(screen.getByRole('listbox')).toBeVisible();
  expect(screen.queryByText(/App identities moved from/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(2);
  overviewState.error = null;
  rerender(<OverviewScreen websiteId="website-1" />);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.getByText(/App identities moved from/)).toBeVisible();
});

test('retries missing timeline markers without refreshing the chart', async () => {
  overviewState.annotationError = new Error('Offline');
  const { user } = render(<OverviewScreen websiteId="website-1" />);
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('Timeline markers couldn’t load');
  await user.click(within(notice).getByRole('button', { name: 'Retry' }));
  expect(refetchAnnotations).toHaveBeenCalledTimes(1);
  expect(refetch).not.toHaveBeenCalled();
});
