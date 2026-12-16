import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const [base, candidate, pairs = '3'] = process.argv.slice(2);
assert(base && candidate && /^[1-9]\d*$/.test(pairs), 'Expected BASE_DIR CANDIDATE_DIR [PAIRS]');
const app = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const board = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const reports = `/websites/${app}/app-reports`;
const next = process.env.MAAP_SERVER === 'node';
const extended = process.env.EXTENDED === '1';
const extraRoutes = {
  '/settings/profile': 'profile',
  '/settings/websites': 'management',
  '/links': 'links',
  '/pixels': 'pixels',
  [`/console/${app}`]: 'console',
  [`/websites/${app}/events`]: 'events',
  [`${reports}/recent-events`]: 'recent',
  [`/websites/${app}/replays`]: 'replays',
  [`/boards/${board}/design`]: 'design',
};

function replayChunk() {
  // Synthetic rrweb metadata, full document and resize, all in a single visit.
  const timestamp = Date.parse('2026-11-01');
  const element = (id, tagName, ...childNodes) => ({
    type: 2,
    id,
    tagName,
    attributes: {},
    childNodes,
  });
  const body = element(4, 'body', { type: 3, id: 5, textContent: 'Recorded checkout' });
  const node = { type: 0, id: 1, childNodes: [element(2, 'html', element(3, 'head'), body)] };
  const events = [
    { type: 4, timestamp, data: { href: 'http://127.0.0.1/home', width: 800, height: 600 } },
    { type: 2, timestamp: timestamp + 1, data: { node, initialOffset: { left: 0, top: 0 } } },
    { type: 3, timestamp: timestamp + 8000, data: { source: 4, width: 800, height: 600 } },
  ];
  return gzipSync(JSON.stringify(events)).toString('base64');
}

const builds = [base, candidate].map((dir, i) => ({
  root: resolve(dir),
  revision: readFileSync(resolve(dir, 'REVISION'), 'utf8').trim(),
  port: 45831 + i,
  samples: [],
}));
const mobile = process.env.MOBILE === '1';
const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const assetTypes = {
  '.js': 'js',
  '.mjs': 'js',
  '.css': 'css',
  '.woff2': 'fonts',
  '.woff': 'fonts',
  '.svg': 'icons',
  '.ico': 'icons',
  '.png': 'icons',
};
for (const build of builds) assert.match(build.revision, /^[a-f0-9]{40}$/);

async function measure(browser, { port, root }, path) {
  const signedIn = path !== '/login' && !path.startsWith('/share/');
  const origin = `http://127.0.0.1:${port}`;
  const context = await browser.newContext({
    baseURL: origin,
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    timezoneId: 'UTC',
    locale: 'en-US',
  });
  const page = await context.newPage();
  const samples = [];
  const failures = [];
  const pending = new Set();
  const encodings = new Map();
  let calls = [];
  let cancelled = [];
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    const rsc = !!request.headers().rsc || url.searchParams.has('_rsc');
    const data = url.pathname.startsWith('/api/');
    if (data || rsc || request.isNavigationRequest()) {
      calls.push({
        path: url.pathname,
        data,
        rsc,
        document: request.isNavigationRequest(),
        duplicate: data && [...pending].some(other => other.url() === request.url()),
      });
    }
    pending.add(request);
  });
  page.on('response', response => {
    const url = new URL(response.url());
    encodings.set(response.url(), response.headers()['content-encoding'] || 'identity');
    const signedOut = !signedIn && url.pathname === '/api/auth/verify' && response.status() === 401;
    const missingRsc = response.request().headers().rsc && response.status() === 404;
    if (response.status() >= 400 && !signedOut && !missingRsc) {
      failures.push(`${response.status()} ${url.pathname}`);
    }
  });
  page.on('requestfinished', request => pending.delete(request));
  page.on('requestfailed', request => {
    pending.delete(request);
    const path = new URL(request.url()).pathname;
    // The browser can cancel speculative RSC or a spinner removed when the data arrives.
    if (
      request.failure().errorText === 'net::ERR_ABORTED' &&
      (request.headers().rsc || path.endsWith('/spinner.svg'))
    ) {
      cancelled.push(path);
    } else {
      failures.push(`${request.failure().errorText} ${path}`);
    }
  });
  try {
    const cdp = mobile || extended ? await context.newCDPSession(page) : null;
    if (mobile) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 80,
        downloadThroughput: 1_250_000,
        uploadThroughput: 250_000,
      });
    }
    let token;
    if (signedIn) {
      const login = await context.request.post('/api/auth/login', {
        data: { username: 'reader', password: 'umami' },
      });
      assert.equal(login.status(), 200);
      token = (await login.json()).token;
      assert(token);
    }
    await page.addInitScript(token => {
      if (window !== window.top) return;
      if (token) localStorage.setItem('umami.auth', JSON.stringify(token));
      const range = `range:${Date.parse('2026-11-01')}:${Date.parse('2026-12-01') - 1}`;
      localStorage.setItem('umami.date-range', JSON.stringify(range));
      performance.setResourceTimingBufferSize(2000);
      window.vitals = { lcpMs: 0, cls: 0, longTaskMs: 0 };
      let start = 0,
        last = 0,
        shifts = 0;
      for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask']) {
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (type === 'largest-contentful-paint') window.vitals.lcpMs = entry.startTime;
            if (type === 'layout-shift' && !entry.hadRecentInput) {
              if (entry.startTime - last >= 1000 || entry.startTime - start >= 5000 || !shifts) {
                shifts = 0;
                start = entry.startTime;
              }
              last = entry.startTime;
              shifts += entry.value;
              window.vitals.cls = Math.max(window.vitals.cls, shifts);
            }
            if (type === 'longtask') window.vitals.longTaskMs += entry.duration;
          }
        }).observe({ type, buffered: true });
      }
      for (const type of ['pointerdown', 'input', 'popstate']) {
        addEventListener(
          type,
          event => {
            if (!window.armed) return;
            window.armed = false;
            window.actionStart = event.timeStamp;
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                window.nextPaintMs = performance.now() - event.timeStamp;
              }),
            );
          },
          true,
        );
      }
    }, token);

    async function step(scenario, action, iteration = 0) {
      const cold = samples.length === 0;
      if (!cold) {
        await page.evaluate(() => {
          performance.clearResourceTimings();
          window.vitals.longTaskMs = 0;
          window.actionStart = window.nextPaintMs = undefined;
          window.armed = true;
        });
      }
      calls = [];
      cancelled = [];
      await action();
      // Poll in the browser at frame cadence; locator retry intervals can add 500 ms.
      const ready = await page.waitForFunction(scenario => {
        if (!document.body) return false;
        const text = document.body.innerText;
        const visible = selector =>
          document.querySelector(selector)?.checkVisibility({ visibilityProperty: true });
        let first, all;
        switch (scenario) {
          case 'profile':
            first = text.includes('Username') && text.includes('reader');
            all = text.includes('Role') && /\bUser\b/.test(text);
            break;
          case 'management':
          case 'links':
          case 'pixels':
            first = text.includes(
              { management: 'Benchmark', links: 'Launch link', pixels: 'Launch pixel' }[scenario],
            );
            all =
              visible('[role=img][aria-label="0 visitors"]') &&
              (scenario !== 'management' || text.includes('Other app'));
            break;
          case 'add-link':
          case 'add-pixel':
            first = visible('[role=dialog] input[name=name]');
            all = text.includes('Save') && text.includes('Cancel');
            break;
          case 'console':
            first = text.includes('Test console') && text.includes('Benchmark');
            all = text.includes('Send event with data') && text.includes('Local events (0)');
            break;
          case 'preview':
            first = text.includes('Local events (1)');
            all = text.includes('button-click') && text.includes('bob');
            break;
          case 'replays':
            first = text.includes('0:08');
            all = visible('input[type=search]');
            break;
          case 'player':
            first = text.includes('3 actions');
            all =
              visible('iframe') &&
              document
                .querySelector('iframe')
                .contentDocument?.body?.innerText.includes('Recorded checkout');
            break;
          case 'recent':
            first = text.includes('Opened') && text.includes('Recent Events');
            all = text.includes('Inspect') && text.includes('700') && visible('input[type=search]');
            break;
          case 'activity':
            first = visible('[role=tabpanel] input[type=search]');
            all = document.querySelector('[role=tabpanel]')?.innerText.includes('Opened');
            break;
          case 'inspect':
            first = text.includes('App event') && text.includes('/home');
            all = text.includes('platform') && text.includes('Android');
            break;
          case 'design':
          case 'cancel-edit':
            first =
              !visible('[role=dialog]') && text.includes('Release health') && text.includes('Save');
            all = text.includes('700') && text.includes('350') && text.includes('Opens');
            break;
          case 'edit-widget':
            first = visible('[role=dialog]') && text.includes('Properties');
            all = Array.from(document.querySelectorAll('[role=dialog] input')).some(
              el => el.value === 'Opens',
            );
            break;
          case 'login':
            first = visible('input[name=username]');
            all = visible('input[name=password]') && visible('button[type=submit]:enabled');
            break;
          case 'workspace':
          case 'search':
            first =
              text.includes('Benchmark') &&
              visible('input[type=search]') &&
              (scenario === 'workspace'
                ? text.includes('Other app')
                : !text.includes('Other app') && location.search.includes('search=Bench'));
            all = /\b70\b/.test(text);
            break;
          case 'versions':
          case 'direct-versions':
            first = text.includes('700 events');
            all = ['1.1', '101', '2.0'].every(value =>
              visible(`[aria-label="${value}: 700 events"]`),
            );
            break;
          case 'board':
          case 'public-board':
          case 'board-reset':
            first = text.includes('700') && text.includes('event occurrences');
            all = text.includes('Android') && text.includes('iOS') && text.includes('350');
            break;
          case 'board-ios':
            first =
              !text.includes('700') && text.includes('350') && text.includes('event occurrences');
            all = text.includes('100%') && text.includes('iOS');
            break;
          case 'events':
          case 'public-events':
            first = text.includes('700');
            all = text.includes('Opened') && visible('canvas');
            break;
          case 'menu':
            first = visible('[role=menu]');
            all = text.includes('Setup') && text.includes('Settings');
            break;
          case 'overview':
          case 'direct-overview':
          case 'back':
            first =
              visible('[role=listbox][aria-label="Daily active app identities"]') &&
              /\b700\b/.test(text);
            all =
              text.includes('Nov 14 — Release') &&
              text.includes('1.1') &&
              text.includes('Day 14') &&
              text.includes('System Versions') &&
              text.includes('Swift');
            break;
        }
        if (!first) return false;
        window.firstPanel ??= performance.now();
        if (!all) return false;
        return new Promise(resolve =>
          requestAnimationFrame(() => {
            const start = window.actionStart ?? 0;
            resolve({ firstMs: window.firstPanel - start, usableMs: performance.now() - start });
            delete window.firstPanel;
          }),
        );
      }, scenario);
      const { firstMs, usableMs } = await ready.jsonValue();
      await ready.dispose();
      // Include the same deferred-loading window for every action, not in the visible timing.
      await page.waitForTimeout(750);
      const { vitals, nextPaintMs, fcpMs, resources } = await page.evaluate(() => ({
        vitals: window.vitals,
        nextPaintMs: window.nextPaintMs,
        fcpMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        resources: performance.getEntriesByType('resource').map(r => ({
          name: r.name,
          bytes: r.transferSize ? r.encodedBodySize : 0,
          transfer: r.transferSize,
          start: r.startTime - (window.actionStart ?? 0),
          end: r.responseEnd - (window.actionStart ?? 0),
        })),
      }));
      assert.deepEqual(failures, [], scenario);
      assert.equal(
        pending.size,
        0,
        `Unfinished: ${[...pending].map(r => new URL(r.url()).pathname)}`,
      );
      if (cold) assert(fcpMs && vitals.lcpMs, `Missing paint entries for ${scenario}`);
      else
        assert(
          Number.isFinite(nextPaintMs),
          `Missing interaction or unexpected reload: ${scenario}`,
        );
      const metrics = {
        firstMs,
        usableMs,
        longTaskMs: vitals.longTaskMs,
        ...(cold ? { fcpMs, lcpMs: vitals.lcpMs, cls: vitals.cls } : { nextPaintMs }),
        documents: calls.filter(r => r.document).length,
        rsc: calls.filter(r => r.rsc).length,
        dataCalls: calls.filter(r => r.data).length,
        duplicates: calls.filter(r => r.duplicate).length,
        cancelled: cancelled.length,
        svgRequests: resources.filter(r => new URL(r.name).pathname.endsWith('.svg')).length,
        apiBytes: 0,
        js: 0,
        css: 0,
        fonts: 0,
        icons: 0,
        other: 0,
        staticBytes: 0,
        readyJs: 0,
        readyStatic: 0,
      };
      const trace = [];
      for (const { name, bytes, transfer, start, end } of resources) {
        const url = new URL(name);
        assert.equal(url.origin, origin, `Unexpected external resource ${url.origin}`);
        const path = url.pathname;
        const encoding = encodings.get(name);
        trace.push({ path, bytes, transfer, encoding, start, end });
        if (path.startsWith('/api/')) {
          metrics.apiBytes += bytes;
          continue;
        }
        if (url.searchParams.has('_rsc')) continue;
        const kind = assetTypes[extname(path)] ?? 'other';
        if (!next && bytes && path.startsWith('/_next/static/') && ['js', 'css'].includes(kind)) {
          assert.equal(encoding, 'br', path);
          assert.equal(
            bytes,
            statSync(resolve(root, `${path.replace('/_next/', '.next/')}.br`)).size,
            path,
          );
        }
        metrics[kind] += bytes;
        metrics.staticBytes += bytes;
        if (end <= metrics.usableMs) {
          metrics.readyStatic += bytes;
          if (kind === 'js') metrics.readyJs += bytes;
        }
      }
      assert.equal(
        trace.filter(r => r.path.startsWith('/api/')).length,
        metrics.dataCalls,
        scenario,
      );
      if (cold) assert(metrics.js > 0, `Missing JS timings: ${scenario}`);
      const errors = pageErrors.splice(0);
      if (errors.length) console.error(scenario, errors);
      samples.push({
        scenario: iteration ? `${scenario}-${iteration}` : scenario,
        cache: cold ? 'cold' : 'warm',
        metrics,
        calls,
        trace,
        errors,
        cancelled,
      });
      console.error(
        port,
        scenario,
        Math.round(usableMs),
        metrics.js,
        metrics.staticBytes,
        metrics.dataCalls,
      );
    }

    async function retained(name, cycle) {
      await cycle(0);
      await cdp.send('Performance.enable');
      const snapshots = [];
      for (let i = 0; i <= 3; i++) {
        if (i) await cycle(i);
        await cdp.send('HeapProfiler.collectGarbage');
        const { usedSize } = await cdp.send('Runtime.getHeapUsage');
        const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
        const { metrics } = await cdp.send('Performance.getMetrics');
        const taskMs = metrics.find(m => m.name === 'TaskDuration').value * 1000;
        const counts = await page.evaluate(() => ({
          styles: document.querySelectorAll('style').length,
          canvases: document.querySelectorAll('canvas').length,
        }));
        snapshots.push({ heapBytes: usedSize, nodes, jsEventListeners, taskMs, ...counts });
      }
      const metrics = {};
      for (const key of Object.keys(snapshots[0]))
        metrics[key] = snapshots.at(-1)[key] - snapshots[0][key];
      samples.push({ scenario: name, cache: 'retained', snapshots, metrics });
    }

    const open = () => page.goto(path, { waitUntil: 'commit' });
    const button = name => page.getByRole('button', { name, exact: true });
    const route = extraRoutes[path];
    if (route) {
      await step(route, open);
      if (route === 'links' || route === 'pixels') {
        const item = route.slice(0, -1);
        await step(`add-${item}`, () => button(`Add ${item}`).click());
      } else if (route === 'console') {
        await step('preview', () => button('Send event with data').click());
      } else if (route === 'events') {
        await step('activity', () =>
          page.getByRole('tab', { name: 'Activity', exact: true }).click(),
        );
      } else if (route === 'recent') {
        await step('inspect', () => button('Inspect').first().click());
      } else if (route === 'replays') {
        const replay = page.locator('[aria-busy=false]').filter({ hasText: '0:08' }).last();
        await step('player', () => replay.getByRole('button').click());
      } else if (route === 'design') {
        const edit = async i => {
          await page.getByText('Opens', { exact: true }).first().hover();
          await step('edit-widget', () => button('Edit').first().click(), i);
          const dialog = page.getByRole('dialog');
          await dialog.locator('input[value="Opens"]').fill('Draft');
          await step(
            'cancel-edit',
            () => dialog.getByRole('button', { name: 'Cancel' }).click(),
            i,
          );
        };
        await retained('editor-growth', edit);
      }
    } else if (path === '/login') {
      await step('login', open);
    } else if (path === '/websites') {
      await step('workspace', open);
      await step('search', () =>
        page.getByRole('searchbox', { name: 'Search apps' }).fill('Bench'),
      );
      await step('overview', () =>
        page.getByRole('link', { name: 'Benchmark', exact: true }).click(),
      );
      const navigate = async i => {
        await step(
          'versions',
          () => page.getByRole('link', { name: 'Versions', exact: true }).click(),
          i,
        );
        await step('back', () => page.goBack(), i);
      };
      if (extended) {
        await retained('navigation-growth', navigate);
        return samples;
      }
      await navigate(0);
      const metrics = {};
      for (const { metrics: m } of samples) {
        for (const key of ['js', 'staticBytes', 'apiBytes', 'dataCalls', 'documents', 'rsc']) {
          metrics[key] = (metrics[key] ?? 0) + m[key];
        }
      }
      samples.push({ scenario: 'journey', cache: 'cumulative', metrics });
    } else if (path === `${reports}/overview`) {
      await step('direct-overview', open);
      await step('menu', () => page.getByRole('button', { name: 'Manage', exact: true }).click());
    } else if (path === `${reports}/versions`) {
      await step('direct-versions', open);
    } else if (path === '/share/bench-site/events') {
      await step('public-events', open);
    } else {
      await step(signedIn ? 'board' : 'public-board', open);
      if (signedIn) {
        const platform = page.getByRole('group', { name: 'Platform' });
        await step('board-ios', () => platform.getByRole('button', { name: 'iOS' }).click());
        await step('board-reset', () =>
          platform.getByRole('button', { name: 'All', exact: true }).click(),
        );
      }
    }
    return samples;
  } catch (error) {
    console.error(page.url(), failures, (await page.locator('body').innerText()).slice(0, 1500));
    throw error;
  } finally {
    await context.close();
  }
}

function compare() {
  const table = [];
  for (const { scenario, cache, metrics } of builds[0].samples[0]) {
    const [before, after] = builds.map(({ samples }) =>
      samples.map(run => run.find(s => s.scenario === scenario)),
    );
    const blocked = after.some(sample => sample.errors?.length);
    const baselineError = before.some(sample => sample.errors?.length);
    for (const metric of Object.keys(metrics)) {
      const values = [before, after].map(samples =>
        samples.map(s => s.metrics[metric]).sort((a, b) => a - b),
      );
      for (const percentile of [50, 75]) {
        const [baseline, candidate] = values.map(
          v => v[Math.ceil((v.length * percentile) / 100) - 1],
        );
        const delta = candidate - baseline;
        let verdict = baselineError ? 'baseline error' : 'no increase';
        if (delta > 0) verdict = 'investigate';
        if (blocked) verdict = 'page error';
        table.push({
          baselineRevision: builds[0].revision,
          candidateRevision: builds[1].revision,
          device: mobile ? 'mobile' : 'desktop',
          scenario,
          cache,
          metric,
          percentile,
          baseline,
          candidate,
          delta,
          verdict,
        });
      }
    }
  }
  return table;
}

const tmp = mkdtempSync('/tmp/maap-browser-');
const env = {
  PATH: process.env.PATH,
  TZ: 'UTC',
  LC_ALL: 'C',
  PGHOST: tmp,
  PGDATA: tmp,
  PGDATABASE: 'postgres',
  PGUSER: 'bench',
};
const run = (cmd, ...args) =>
  execFileSync(cmd, args, { env, stdio: ['ignore', 'ignore', 'inherit'] });
const servers = [];
let browser;
let started = false;
try {
  run('initdb', '-U', 'bench', '-A', 'trust', '-E', 'UTF8');
  const options = "-c listen_addresses='' -k . -c shared_buffers=64MB";
  run('pg_ctl', '-l', `${tmp}/postgres.log`, '-o', options, '-w', 'start');
  started = true;
  run(
    'psql',
    '-Xq',
    '--set=ON_ERROR_STOP=1',
    `--set=app=${app}`,
    `--set=board=${board}`,
    `--set=extended=${extended}`,
    `--set=replay=${extended ? replayChunk() : ''}`,
    ...globSync('prisma/migrations/*/migration.sql')
      .sort()
      .flatMap(file => ['-f', file]),
    '-f',
    'tests/maap/browser-seed.sql',
  );
  for (const build of builds) {
    const { port, root } = build;
    const pinned = resolve(root, 'maap-server');
    build.serverPath = next
      ? process.execPath
      : existsSync(pinned)
        ? pinned
        : resolve('rust/target/release/maap-server');
    const server = spawn(build.serverPath, next ? ['server.js'] : [], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'inherit'],
      env: {
        ...env,
        PORT: port,
        HOSTNAME: '127.0.0.1',
        APP_SECRET: randomUUID(),
        PRIVATE_MODE: '1',
        ENABLE_TEST_CONSOLE: extended ? '1' : '',
        NEXT_TELEMETRY_DISABLED: '1',
        HTTPS_PROXY: 'http://127.0.0.1:1',
        TOKIO_WORKER_THREADS: '2',
        DATABASE_URL: `postgresql://bench@localhost/postgres?host=${encodeURIComponent(tmp)}`,
      },
    });
    servers.push(server);
    await new Promise((ready, reject) => {
      server.once('error', reject);
      server.once('exit', code => reject(new Error(`Server exited: ${code}`)));
      createInterface(server.stdout).on('line', line => {
        if (
          next ? line.includes('Ready in') : line.includes(`listening on http://127.0.0.1:${port}`)
        )
          ready();
      });
    });
  }
  browser = await chromium.launch({
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  for (let pair = 0; pair < Number(pairs); pair++) {
    for (const build of pair % 2 ? [...builds].reverse() : builds) {
      const samples = [];
      for (const path of extended
        ? [...Object.keys(extraRoutes), '/websites']
        : [
            '/login',
            '/websites',
            `${reports}/overview`,
            `${reports}/versions`,
            `/boards/${board}`,
            '/share/bench-board',
            '/share/bench-site/events',
          ]) {
        samples.push(...(await measure(browser, build, path)));
      }
      build.samples.push(samples);
    }
  }
  const table = compare();
  console.log(
    JSON.stringify({
      server: next ? 'node' : 'rust',
      extended,
      chromium: browser.version(),
      viewport,
      pairs: Number(pairs),
      builds,
      table,
    }),
  );
  if (
    table.some(
      row =>
        row.verdict === 'page error' ||
        (builds[0].root !== builds[1].root && row.percentile === 75 && row.delta > 0),
    )
  )
    process.exitCode = 2;
} finally {
  await browser?.close();
  for (const server of servers) server.kill();
  if (started) run('pg_ctl', '-m', 'fast', '-w', 'stop');
  rmSync(tmp, { recursive: true });
}
