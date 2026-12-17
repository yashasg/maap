import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { authHeaders, deleteWebsite, loginPage } from './helpers';

test('static-shell tabs and table refreshes never reload or discard loaded content', async ({
  page,
}) => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const root = `/websites/${id}`;
  const reports = `${root}/app-reports`;
  let release: (() => void) | undefined;
  let delayEvents = false;
  let eventRequests = 0;
  const documentRequests: string[] = [];
  const rscRequests: string[] = [];
  page.on('request', request => {
    if (request.isNavigationRequest()) documentRequests.push(request.url());
    if (request.headers().rsc) rscRequests.push(request.url());
  });
  // Match Rust's absent RSC endpoint, without requiring a database.
  await page.route('**/*', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.headers().rsc) return route.fulfill({ status: 404 });
    if (!path.startsWith('/api/')) return route.continue();
    let json: unknown = {};
    if (path === '/api/auth/verify') json = { id: 'reader', username: 'reader', role: 'user' };
    else if (path === `/api/websites/${id}`) {
      json = { id, name: 'Navigation fixture', domain: 'app.ios' };
    } else if (path.endsWith('/app-reports/overview')) {
      json = {
        range: { timezone: 'UTC' },
        summary: { users: 12, events: 20, usersLastHour: 1, mostUsedSdk: 'Swift', errors: null },
        dailyUsers: [{ x: '2026-03-09', y: 12 }],
        retention: [],
        dimensions: { appVersion: [], systemVersion: [] },
      };
    } else if (path.endsWith('/events')) {
      eventRequests++;
      if (delayEvents) await new Promise<void>(resolve => (release = resolve));
      json = {
        data: [
          {
            id: 'event-1',
            sessionId: 'session-1',
            createdAt: new Date().toISOString(),
            eventName: 'Checkout opened',
            urlPath: '/checkout',
            country: 'US',
            os: 'iOS',
            browser: 'Safari',
          },
        ],
        count: 1,
        page: 1,
        pageSize: 20,
      };
    } else if (path.endsWith('/event-data/fields')) json = [];
    else if (path.endsWith('/websites') || path.endsWith('/teams')) {
      json = { data: [], count: 0, page: 1, pageSize: 20 };
    }
    return route.fulfill({ json });
  });

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await Promise.all([page.waitForResponse('**/api/auth/verify'), page.goto('/websites')]);
    // Rust serves this same entry point at property URLs.
    await page.evaluate(
      url => window.history.replaceState(null, '', url),
      `${reports}/overview?date=30day&testMode=true`,
    );
    const tabs = page.getByRole('navigation', { name: 'App reports', exact: true });
    await expect(page).toHaveTitle('Overview — Navigation fixture | Maap');
    await tabs.getByRole('link', { name: 'Explore', exact: true }).click();
    await expect(page.getByText('Checkout opened', { exact: true })).toBeVisible();
    await expect(page).toHaveTitle('Recent Events — Navigation fixture | Maap');
    await expect(page.locator('head > title')).toHaveCount(1);
    await expect(page.locator('next-route-announcer [role=alert]')).toHaveText(
      'Recent Events — Navigation fixture | Maap',
    );
    if (width === 1440) {
      await expect(page.getByRole('columnheader', { name: 'View details' })).toBeVisible();
    } else {
      await expect(page.getByText('View details', { exact: true })).toHaveCount(0);
    }
    const header = await page.getByRole('main').locator('header').first().elementHandle();
    const documentsBefore = documentRequests.length;
    rscRequests.length = 0;
    const sidebar = page.getByRole('navigation', { name: 'Explore reports' });
    await sidebar.getByRole('link', { name: 'Parameters', exact: true }).click();
    await expect(page).toHaveURL(`${reports}/parameters?date=30day&testMode=true`);
    await expect(page).toHaveTitle('Parameters — Navigation fixture | Maap');
    await expect(sidebar.getByRole('link', { name: 'Parameters', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(documentRequests).toHaveLength(documentsBefore);
    expect(rscRequests).toEqual([]);
    expect(await header?.evaluate(node => node.isConnected)).toBe(true);
    await page.goBack();
    await expect(page.getByText('Checkout opened', { exact: true })).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(`${reports}/parameters?date=30day&testMode=true`);
    await sidebar.getByRole('link', { name: 'Recent Events', exact: true }).click();
    await expect(page.getByText('Checkout opened', { exact: true })).toBeVisible();
    await tabs.getByRole('button', { name: 'Manage', exact: true }).click();
    await page.getByRole('menuitemradio', { name: 'Setup', exact: true }).click();
    await expect(page).toHaveURL(`${reports}/setup?date=30day&testMode=true`);
    await expect(page).toHaveTitle('Setup — Navigation fixture | Maap');
    await tabs.getByRole('link', { name: 'Explore', exact: true }).click();
    await expect(page.getByText('Checkout opened', { exact: true })).toBeVisible();

    delayEvents = true;
    const requestsBefore = eventRequests;
    const cell = await page.getByText('Checkout opened', { exact: true }).elementHandle();
    try {
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await expect.poll(() => eventRequests).toBeGreaterThan(requestsBefore);
      await expect(page.getByRole('button', { name: 'Refreshing…', exact: true })).toBeVisible();
      await expect(page.getByText('Checkout opened', { exact: true })).toBeVisible();
      expect(await cell?.evaluate(node => node.isConnected)).toBe(true);
    } finally {
      delayEvents = false;
      release?.();
      release = undefined;
    }
    await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeVisible();
    delayEvents = true;
    const searchRequests = eventRequests;
    const search = page.getByRole('searchbox');
    try {
      await search.fill('checkout');
      await expect.poll(() => eventRequests).toBeGreaterThan(searchRequests);
      await expect(page.getByText('Checkout opened', { exact: true })).toBeVisible();
      await expect(search).toBeFocused();
      await expect(search).toHaveValue('checkout');
    } finally {
      delayEvents = false;
      release?.();
      release = undefined;
    }
    await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeVisible();
    await search.clear();
    await expect(page).toHaveURL(`${reports}/recent-events?date=30day&testMode=true&page=1`);
    await page.getByRole('button', { name: 'Test Mode', exact: true }).click();
    await expect(page).toHaveURL(`${reports}/recent-events?date=30day`);
    expect(documentRequests).toHaveLength(documentsBefore);
    expect(rscRequests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: test.info().outputPath(`navigation-${width}.png`) });
  }
});

test.describe('touch report navigation', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 900 } });
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const reports = `/websites/${id}/app-reports`;
  const urlPath = `/checkout/${'chapter-17/'.repeat(36)}end`;

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      let json: unknown = { data: [], count: 0, page: 1, pageSize: 20 };
      if (path === '/api/auth/verify') json = { id: 'reader', username: 'reader', role: 'user' };
      if (path === `/api/websites/${id}`)
        json = { id, name: 'Navigation fixture', domain: 'app.ios' };
      if (path.endsWith('/overview')) json = { summary: { users: 12, errors: 0 } };
      if (path.endsWith('/events')) {
        json = {
          data: [
            {
              websiteId: id,
              id: 'event-2',
              createdAt: new Date().toISOString(),
              eventName: 'Checkout opened',
            },
            {
              websiteId: id,
              id: 'event-1',
              createdAt: new Date().toISOString(),
              urlPath,
              hasData: true,
            },
          ],
          count: 2,
          page: 1,
          pageSize: 20,
        };
      }
      if (path === `/api/websites/${id}/event-data/event-1`) {
        json = [{ dataKey: 'plan', stringValue: 'pro' }];
      }
      return route.fulfill({ json });
    });
  });

  for (const [locale, width] of [
    ['en-US', 390],
    ['ar-SA', 320],
  ] as const) {
    const openRecentEvents = async (page: Page, url: string) => {
      await page.addInitScript(
        value => localStorage.setItem('umami.locale', JSON.stringify(value)),
        locale,
      );
      await Promise.all([page.waitForResponse('**/api/auth/verify'), page.goto('/websites')]);
      await page.evaluate(url => history.pushState(null, '', url), url);
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar-SA' ? 'rtl' : 'ltr');
      const inspect = page
        .getByRole('button', { name: locale === 'ar-SA' ? 'فحص' : 'Inspect' })
        .nth(1);
      const title = locale === 'ar-SA' ? 'تفاصيل الحدث' : 'Event details';
      const dialog = page.getByRole('dialog', { name: `${title}: ${urlPath}` });
      const close = dialog.getByRole('button', { name: 'Close', exact: true });
      const plan = dialog.getByText('pro', { exact: true });
      return { inspect, dialog, close, plan };
    };

    test(`keeps long event details and Close in view at ${width}px (${locale})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 568 });
      const { inspect, dialog, close, plan } = await openRecentEvents(
        page,
        `${reports}/recent-events`,
      );
      await inspect.tap();
      await expect(dialog).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await expect(plan).toBeAttached();
      await expect(plan).not.toBeInViewport();
      await plan.scrollIntoViewIfNeeded();
      await expect(plan).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await close.tap();
      await expect(dialog).toBeHidden();
      await expect(inspect).toBeFocused();
      await inspect.press('Enter');
      await expect(dialog).toBeVisible();
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(inspect).toBeFocused();
      await page.setViewportSize({ width, height: 568 });
      await expect(dialog).toBeHidden();
    });

    test(`keeps Inspect focused when tablet rotation replaces cards with rows (${locale})`, async ({
      page,
    }) => {
      const portrait = { width: 768, height: 1024 };
      const landscape = { width: 1024, height: 768 };
      const url = `${reports}/recent-events?date=30day&testMode=true`;
      let properties = 0;
      page.on('request', request => {
        if (request.url().includes('/event-data/event-1')) properties++;
      });
      await page.setViewportSize(portrait);
      const { inspect, dialog, close, plan } = await openRecentEvents(page, url);
      await expect(inspect).toBeVisible();
      expect(properties).toBe(0);
      await inspect.press('Enter');
      await expect(plan).toBeAttached();
      await expect(close).toBeFocused();
      const details = await plan.elementHandle();
      for (const viewport of [landscape, portrait, landscape]) {
        await page.setViewportSize(viewport);
        await expect(page.locator('main table')).toHaveCount(viewport === landscape ? 1 : 0);
        await expect(close).toBeFocused();
        await expect(close).toBeInViewport({ ratio: 1 });
        expect(await details.evaluate(node => node.isConnected)).toBe(true);
        await expect(page).toHaveURL(url);
      }
      expect(properties).toBe(1);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(inspect).toBeFocused();
      const table = page.locator('main table');
      expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await inspect.press('Enter');
      await expect(
        page.locator('[data-testid="toggletip-content"]').getByRole('dialog'),
      ).toBeVisible();
      await page.setViewportSize(portrait);
      await expect(page.locator('main table')).toHaveCount(0);
      await expect(close).toBeFocused();
      await expect(close).toBeInViewport({ ratio: 1 });
      await close.tap();
      await expect(dialog).toBeHidden();
      await expect(inspect).toBeFocused();
    });
  }

  test('reveals the active tab in either direction and keeps event filters tappable', async ({
    page,
  }) => {
    await Promise.all([page.waitForResponse('**/api/auth/verify'), page.goto('/websites')]);
    const tabs = page.getByRole('navigation', { name: 'App reports', exact: true });
    const pageTop = () => page.getByRole('main').evaluate(el => el.getBoundingClientRect().top);
    for (const dir of ['ltr', 'rtl']) {
      await page.evaluate(
        ({ dir, reports }) => {
          document.documentElement.dir = dir;
          window.history.pushState(null, '', `${reports}/setup`);
        },
        { dir, reports },
      );
      const manage = tabs.getByRole('button', { name: 'Manage' });
      await expect(manage).toHaveAttribute('aria-current', 'location');
      await expect(manage).toBeInViewport({ ratio: 1 });
      await manage.focus();
      await manage.evaluate(el => el.parentElement.scrollTo(0, 0));
      const explore = tabs.getByRole('link', { name: 'Explore' });
      await expect(explore).not.toBeInViewport();
      const top = await pageTop();
      await page.evaluate(
        url => window.history.pushState(null, '', url),
        `${reports}/recent-events`,
      );
      await expect(explore).toHaveAttribute('aria-current', 'location');
      await expect(explore).toBeInViewport({ ratio: 1 });
      await expect(manage).toBeFocused();
      expect(await pageTop()).toBe(top);
      const search = await page.getByRole('searchbox').boundingBox();
      expect(search?.height).toBeGreaterThanOrEqual(44);
      for (const name of ['Views', 'Events', 'All']) {
        const radio = page.getByRole('radio', { name, exact: true });
        const box = await radio.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
        await radio.tap();
        await expect(radio).toBeChecked();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );

      const banner = page.getByRole('banner');
      await expect(banner.getByRole('button', { name: 'Teams: reader' })).toBeInViewport();
      for (const size of ['87.5%', '175%']) {
        const scaled = await page.addStyleTag({ content: `html { font-size: ${size} }` });
        for (const control of [
          banner.getByRole('link', { name: 'Maap' }),
          banner.getByRole('button', { name: 'Profile: reader' }),
        ]) {
          await expect(control).toBeInViewport({ ratio: 1 });
          const box = await control.boundingBox();
          expect(box?.width).toBeGreaterThanOrEqual(44);
          expect(box?.height).toBeGreaterThanOrEqual(44);
        }
        const appName = banner.getByText('Navigation fixture', { exact: true });
        expect(await appName.evaluate(el => el.clientWidth)).toBeGreaterThanOrEqual(64);
        await scaled.evaluate(el => el.remove());
      }

      await page.setViewportSize({ width: 1280, height: 900 });
      await page.evaluate(url => history.pushState(null, '', url), `${reports}/playground`);
      const playground = page.getByRole('link', { name: 'Playground', exact: true });
      await expect(playground).toHaveAttribute('aria-current', 'page');
      await page.setViewportSize({ width: 320, height: 900 });
      await expect(explore).toBeInViewport({ ratio: 1 });
      await expect(playground).toBeInViewport({ ratio: 1 });
    }
  });
});

test('platform shortcuts intersect with saved card rules without leaving the dashboard', async ({
  page,
}) => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const board = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Release health',
    type: 'website',
    parameters: {
      websiteId: id,
      rows: [
        {
          id: 'row',
          columns: [
            {
              id: 'column',
              component: {
                type: 'EventStatCard',
                title: 'Pro checkouts',
                props: {
                  eventName: 'Checkout',
                  filters: [{ property: 'plan', operator: 'eq', value: 'pro' }],
                },
              },
            },
          ],
        },
      ],
    },
  };
  const scope = `dashboardId=${board.id}&date=30day&compare=yoy&testMode=true`;
  const path = `/websites/${id}/app-reports/dashboards`;
  let boardUnavailable = true;
  await page.route('**/api/**', async route => {
    const { pathname, searchParams } = new URL(route.request().url());
    let json: unknown = {};
    if (pathname === '/api/auth/verify') json = { id: 'reader', username: 'reader', role: 'user' };
    else if (pathname === `/api/websites/${id}`) json = { id, name: 'Store', domain: 'app.ios' };
    else if (pathname === '/api/boards') json = { data: [board], count: 1, page: 1, pageSize: 100 };
    else if (pathname === `/api/boards/${board.id}`) {
      if (boardUnavailable) {
        boardUnavailable = false;
        return route.fulfill({
          status: 503,
          json: { error: { message: 'Temporarily unavailable' } },
        });
      }
      json = board;
    } else if (pathname.endsWith('/app-reports/overview')) {
      json = { summary: { users: 57, mostUsedSdk: 'Swift', errors: 0 } };
    } else if (pathname.endsWith('/event-data/fields')) {
      json = [
        { propertyName: 'platform', dataType: 1, total: 33 },
        { propertyName: 'renewal', dataType: 3, total: 35 },
      ];
    } else if (pathname.endsWith('/event-data/values')) {
      expect(searchParams.get('propertyName')).toBe('platform');
      json = [
        { value: 'iOS', total: 21 },
        { value: 'web', total: 12 },
        { value: 'mobile'.repeat(20), total: 1 },
        { value: 'desktop'.repeat(20), total: 1 },
        { value: 'Web', total: 1 },
      ];
    } else if (pathname.endsWith('/events/stats')) {
      const rules = [...searchParams].filter(([key]) => /^epf\d+$/.test(key)).map(([, v]) => v);
      expect(rules).toContain('1.eq.plan.pro');
      expect(searchParams.get('event')).toBe('eq.Checkout');
      expect(searchParams.get('compare')).toBe('yoy');
      expect(searchParams.get('tag')).toBe('test');
      const platform = rules.filter(rule => rule.startsWith('1.eq.platform.'));
      expect(platform.length).toBeLessThanOrEqual(1);
      let events = rules.includes('3.eq.renewal.true') ? 35 : 49;
      if (platform.length) {
        expect(rules).toContain('3.eq.renewal.true');
        events = platform[0] === '1.eq.platform.iOS' ? 21 : 12;
      }
      json = { data: { events } };
    } else if (pathname.endsWith('/websites') || pathname.endsWith('/teams')) {
      json = { data: [], count: 0, page: 1, pageSize: 20 };
    }
    return route.fulfill({ json });
  });
  await Promise.all([page.waitForResponse('**/api/auth/verify'), page.goto('/websites')]);
  await page.evaluate(url => window.history.replaceState(null, '', url), `${path}?${scope}`);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  const platform = page.getByRole('group', { name: 'Platform' });
  await expect(page.getByText('Could not load this dashboard.')).toBeVisible();
  await button('Retry').click();
  await expect(page.getByText('49', { exact: true })).toBeVisible();
  await button('Filter').click();
  await page.getByRole('tab', { name: /event properties/i }).click();
  await page.getByRole('dialog').getByText('renewal', { exact: true }).click();
  await button('Apply').click();
  await expect(page.getByText('35', { exact: true })).toBeVisible();
  await platform.getByRole('button', { name: 'More' }).click();
  await expect(page.getByText('"Web"', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await platform.getByRole('button', { name: 'iOS' }).click();
  await expect(page.getByText('21', { exact: true })).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('dashboard-desktop.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await platform.evaluate(el => el.getBoundingClientRect().width <= innerWidth)).toBe(true);
  const web = platform.getByRole('button', { name: 'Web', exact: true });
  await web.click();
  await expect(web).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(url => url.searchParams.get('epf1') === '1.eq.platform.web');
  await expect(page.getByText('12', { exact: true })).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('dashboard-mobile.png'),
    fullPage: true,
    animations: 'disabled',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await platform.getByRole('button', { name: 'All' }).click();
  await expect(page).toHaveURL(`${path}?${scope}&epf0=3.eq.renewal.true`);
  await expect(page.getByText('35', { exact: true })).toBeVisible();
  await button('Clear all').click();
  await expect(page).toHaveURL(`${path}?${scope}`);
  await expect(page.getByText('49', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: board.name })).toBeVisible();
});

test('websites use the shared report shell on home, deep links, settings and mobile', async ({
  page,
  request,
}) => {
  const auth = await loginPage(page, request);
  const ids: string[] = [];
  try {
    for (const domain of ['example.org', 'app.ios']) {
      const response = await request.post('/api/websites', {
        headers: authHeaders(auth),
        data: { name: `Shared UI ${domain} ${randomUUID()}`, domain },
      });
      expect(response.status()).toBe(200);
      ids.push((await response.json()).id);
    }
    const [websiteId, appId] = ids;
    const root = `/websites/${websiteId}`;
    const appRequests: string[] = [];
    page.on('request', request => {
      if (request.url().includes(`/api/websites/${websiteId}/app-reports/`)) {
        appRequests.push(request.url());
      }
    });
    await page.goto(`${root}?date=30day&testMode=true`);
    const header = page.getByRole('main').locator('header').first();
    await expect(header.getByText('Visitors', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Maap', exact: true })).toBeVisible();
    const shellClass = await header.locator('..').getAttribute('class');
    if (!shellClass) throw new Error('Missing report shell class');
    const tabs = page.getByRole('navigation', { name: 'Reports', exact: true });
    const behaviorIcon = tabs.getByRole('link', { name: 'Behavior', exact: true }).locator('svg');
    await expect(behaviorIcon).toHaveCSS('height', '16px');
    await expect(behaviorIcon).toHaveCSS('width', '16px');
    const traffic = page.getByRole('navigation', { name: 'Traffic reports' });
    await expect(traffic.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await traffic.getByRole('link', { name: 'Events', exact: true }).click();
    await expect(page).toHaveURL(`${root}/events?date=30day&testMode=true`);
    const events = page.getByRole('tablist', { name: 'Events', exact: true });
    await expect(events.getByRole('tab', { name: 'Chart', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('tabpanel', { name: 'Chart', exact: true })).toBeVisible();
    await expect(traffic.getByRole('link', { name: 'Events', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('button', { name: 'Test Mode', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'Test Mode', exact: true }).click();
    await expect(page).toHaveURL(`${root}/events?date=30day`);
    await page.reload();
    await expect(header.getByText('Visitors', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Test Mode', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await tabs.getByRole('link', { name: 'Settings', exact: true }).click();
    await expect(page).toHaveURL(`${root}/settings?date=30day`);
    await expect(tabs.getByRole('link', { name: 'Settings', exact: true })).toHaveAttribute(
      'aria-current',
      'location',
    );
    await expect(page.getByRole('button', { name: 'Test Mode', exact: true })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${root}/sessions?date=30day`);
    await expect(behaviorIcon).toHaveCSS('height', '16px');
    await expect(traffic.getByRole('link', { name: 'Sessions', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const pickerBox = await page.getByRole('combobox').first().boundingBox();
    const accountBox = await page.getByTestId('button-profile').boundingBox();
    if (!pickerBox || !accountBox) throw new Error('Missing mobile picker or account button');
    expect(accountBox.x).toBeGreaterThanOrEqual(pickerBox.x + pickerBox.width);
    expect(appRequests).toEqual([]);

    await page.goto(`/websites/${appId}/app-reports/versions?date=30day`);
    await expect(header.getByText('Most used SDK', { exact: true })).toBeVisible();
    await expect(header.locator('..')).toHaveAttribute('class', shellClass);
    await expect(page.getByRole('navigation', { name: 'Metrics reports' })).toBeVisible();
  } finally {
    for (const id of ids) await deleteWebsite(request, auth, id);
  }
});

test('a native app can navigate every Metrics report without losing Test Mode', async ({
  page,
  request,
}) => {
  const auth = await loginPage(page, request);
  const created = await request.post('/api/websites', {
    headers: authHeaders(auth),
    data: { name: `Metrics ${randomUUID()}`, domain: 'app.ios' },
  });
  expect(created.status()).toBe(200);
  const { id } = await created.json();
  try {
    const root = `/websites/${id}/app-reports`;
    const propertyRoute = `**/api/websites/${id}`;
    let release!: () => void;
    const pending = new Promise<void>(resolve => {
      release = resolve;
    });
    await page.route(propertyRoute, async route => {
      await pending;
      await route.continue();
    });
    try {
      await Promise.all([
        page.waitForRequest(propertyRoute),
        page.goto(`${root}/versions?testMode=true&date=30day`, { waitUntil: 'domcontentloaded' }),
      ]);
      await expect(page.getByRole('status', { name: 'Loading', exact: true })).toBeVisible();
      await expect(page.locator(`a[href*="/websites/${id}/events"]`)).toHaveCount(0);
    } finally {
      release();
    }
    const sidebar = page.getByRole('navigation', { name: 'Metrics reports' });
    for (const name of ['Devices', 'Errors', 'Localization', 'Accessibility', 'Versions']) {
      const link = sidebar.getByRole('link', { name, exact: true });
      await link.click();
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { name, exact: true }).last()).toBeVisible();
      const url = new URL(page.url());
      expect(url.pathname).toBe(`${root}/${name.toLowerCase()}`);
      expect(url.searchParams.get('testMode')).toBe('true');
    }
  } finally {
    await deleteWebsite(request, auth, id);
  }
});
