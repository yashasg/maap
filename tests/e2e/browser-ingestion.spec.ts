import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { authHeaders, deleteWebsite, loginViaApi } from './helpers';

// Serve a real loopback document so Chromium enforces CORS without a mocked network context.
async function servePage(html: string) {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing browser origin port');
  return { server, port: address.port };
}

test('cross-origin browser ingestion persists events and exposes errors', async ({
  page,
  request,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Missing collector base URL');
  const auth = await loginViaApi(request);
  const website = randomUUID();
  const created = await request.post('/api/websites', {
    headers: authHeaders(auth),
    data: { id: website, name: 'Browser ingestion', domain: 'localhost' },
  });
  expect(created.status()).toBe(200);

  const { server, port } = await servePage('<!doctype html><title>Browser ingestion</title>');
  try {
    const browserOrigin = `http://localhost:${port}`;
    expect(browserOrigin).not.toBe(new URL(baseURL).origin);
    await page.goto(browserOrigin);

    const startAt = Date.now() - 60_000;
    const paths = [
      '/api/send',
      '/api/batch',
      '/v2',
      '/v2/',
      '/v2/namespace/browser',
      '/v2/namespace/browser/',
    ];
    const expectedPaths: string[] = [];
    let cache = '';
    for (const [index, path] of paths.entries()) {
      const url = new URL(path, baseURL).href;
      const eventPath = `/browser-ingestion/${index}`;
      const event = {
        type: 'event',
        payload: { website, hostname: 'localhost', url: eventPath },
      };
      const body = path.startsWith('/v2')
        ? [
            {
              appID: website,
              clientUser: 'b'.repeat(64),
              type: 'TelemetryDeck.Navigation.pathChanged',
              payload: { 'TelemetryDeck.Navigation.destinationPath': eventPath },
            },
            { appID: 'invalid', type: 'InvalidSignal' },
          ]
        : path === '/api/batch'
          ? [event, { ...event, payload: { ...event.payload, website: randomUUID() } }]
          : event;

      const preflight = await request.fetch(url, {
        method: 'OPTIONS',
        maxRedirects: 0,
        headers: {
          Origin: browserOrigin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'content-type,x-umami-cache',
        },
      });
      expect(preflight.status(), `${path} preflight must not redirect`).toBe(204);
      expect(preflight.headers()['access-control-allow-origin']).toBe(browserOrigin);
      expect(preflight.headers().vary.toLowerCase()).toContain('origin');
      expect(preflight.headers()['access-control-allow-methods']).toContain('POST');

      const response = await page.evaluate(
        async ({ url, body, cache }) => {
          const response = await fetch(url, {
            method: 'POST',
            credentials: 'omit',
            headers: {
              'Content-Type': 'application/json',
              ...(cache ? { 'x-umami-cache': cache } : {}),
            },
            body: JSON.stringify(body),
          });
          return { status: response.status, body: await response.json() };
        },
        { url, body, cache },
      );
      expect(response.status, path).toBe(200);
      if (path.startsWith('/v2')) {
        expect(response.body).toEqual({ accepted: 1, rejected: 1, dropped: 0 });
      } else if (path === '/api/batch') {
        expect(response.body).toMatchObject({ size: 2, processed: 1, errors: 1 });
        expect(response.body.details[0].index).toBe(1);
      } else {
        expect(response.body).toMatchObject({
          cache: expect.any(String),
          sessionId: expect.any(String),
          visitId: expect.any(String),
        });
        cache = response.body.cache;
        const repeated = await page.evaluate(
          async ({ url, event, cache }) => {
            const response = await fetch(url, {
              method: 'POST',
              credentials: 'omit',
              headers: { 'Content-Type': 'application/json', 'x-umami-cache': cache },
              body: JSON.stringify(event),
            });
            return { status: response.status, body: await response.json() };
          },
          {
            url,
            event: { ...event, payload: { ...event.payload, url: '/browser-ingestion/repeat' } },
            cache,
          },
        );
        expect(repeated.status).toBe(200);
        expect(repeated.body.sessionId).toBe(response.body.sessionId);
        expect(repeated.body.visitId).toBe(response.body.visitId);
        expectedPaths.push('/browser-ingestion/repeat');
      }
      expectedPaths.push(eventPath);

      const invalid = await page.evaluate(async url => {
        const response = await fetch(url, {
          method: 'POST',
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json' },
          body: '[',
        });
        return { status: response.status, body: await response.text() };
      }, url);
      expect(invalid.status, `${path} invalid body`).toBe(400);
      expect(invalid.body).not.toBe('');
    }

    const metricsPath = `/api/websites/${website}/metrics`;
    const params = { startAt, endAt: Date.now() + 1000, type: 'path' };
    const metrics = await request.get(metricsPath, { headers: authHeaders(auth), params });
    expect(metrics.status()).toBe(200);
    expect(await metrics.json()).toEqual(
      expect.arrayContaining(expectedPaths.map(x => ({ x, y: 1 }))),
    );
    expect(await metrics.json()).toHaveLength(expectedPaths.length);

    // New documents have neither the in-memory tracker cache nor the SDK's old clientUser.
    for (let reload = 0; reload < 5; reload++) {
      await page.reload();
      const result = await page.evaluate(
        async ({ collector, website, reload }) => {
          const response = await fetch(`${collector}/v2/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify([
              {
                appID: website,
                clientUser: String(reload).repeat(64),
                type: 'TelemetryDeck.Navigation.pathChanged',
                payload: { 'TelemetryDeck.Navigation.destinationPath': '/reload' },
              },
            ]),
          });
          return response.json();
        },
        { collector: baseURL, website, reload },
      );
      expect(result).toEqual({ accepted: 1, rejected: 0, dropped: 0 });
    }
    const statsUrl = `/api/websites/${website}/stats`;
    const statsParams = { startAt, endAt: Date.now() + 1000 };
    const before = await (
      await request.get(statsUrl, { headers: authHeaders(auth), params: statsParams })
    ).json();
    expect(Number(before.visitors)).toBe(1);
    expect(Number(before.pageviews)).toBe(expectedPaths.length + 5);

    // A cached website token must not authorize a different browser origin.
    for (const url of [`/console/${website}`, '/websites', '/']) {
      const response = await request.post('/api/send', {
        headers: { origin: 'https://maap.kashiworks.com', 'x-umami-cache': cache },
        data: { type: 'event', payload: { website, hostname: 'maap.kashiworks.com', url } },
      });
      expect(response.status()).toBe(403);
    }
    const after = await (
      await request.get(statsUrl, {
        headers: authHeaders(auth),
        params: { ...statsParams, endAt: Date.now() + 1000 },
      })
    ).json();
    expect(after.visitors).toBe(before.visitors);
    expect(after.pageviews).toBe(before.pageviews);

    const unauthorized = await request.get(metricsPath, { params });
    expect(unauthorized.status()).toBe(401);
  } finally {
    await server[Symbol.asyncDispose]();
    await deleteWebsite(request, auth, website);
  }
});

test('an app accepts its explicitly listed tracker origin alongside native iOS', async ({
  page,
  request,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Missing collector base URL');
  const auth = await loginViaApi(request);
  const headers = authHeaders(auth);
  const website = randomUUID();
  const domain = 'https://apps.apple.com/us/app/chaal-chess-position-analyzer/id6796217523';
  const publicOrigin = `https://${website}.example`;
  const collector = new URL('/api/send', baseURL).href;
  const api = `/api/websites/${website}`;
  const startAt = Date.now() - 60_000;
  const configure = async (origins: string[]) => {
    const response = await request.post(`${api}/browser-origins`, {
      headers,
      data: { origins },
    });
    expect(response.status()).toBe(200);
  };
  const trackerHeaders = [
    'content-type',
    'x-umami-cache',
    'x-umami-website-id',
    'x-umami-hostname',
  ];
  const preflight = (origin: string) =>
    request.fetch(collector, {
      method: 'OPTIONS',
      headers: {
        origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': trackerHeaders.join(','),
      },
    });
  const created = await request.post('/api/websites', {
    headers,
    data: { id: website, name: 'Shared app', domain },
  });
  expect(created.status()).toBe(200);
  const { server, port } = await servePage(
    `<script defer src="${new URL('/script.js', baseURL)}" data-website-id="${website}" data-tag="webapp"></script>`,
  );
  const origin = `http://127.0.0.1:${port}`;
  try {
    await configure([origin, `${publicOrigin.toUpperCase()}:443/`]);
    const options = await preflight(publicOrigin);
    expect(options.status()).toBe(204);
    expect(options.headers()['access-control-allow-origin']).toBe(publicOrigin);
    expect(options.headers().vary.toLowerCase()).toContain('origin');
    expect(options.headers()['access-control-allow-headers'].toLowerCase().split(/,\s*/)).toEqual(
      expect.arrayContaining(trackerHeaders),
    );

    const tracked = page.waitForResponse(
      r => r.url() === collector && r.request().method() === 'POST',
    );
    await page.goto(`${origin}/opening`);
    const pageview = await tracked;
    expect(pageview.status()).toBe(200);
    expect(pageview.headers()['access-control-allow-origin']).toBe(origin);
    const { cache } = await pageview.json();
    expect(cache).toEqual(expect.any(String));
    await page.waitForFunction(() => !!window.umami?.getSession().cache);
    const custom = page.waitForResponse(
      r => r.url() === collector && r.request().method() === 'POST',
    );
    await page.evaluate(() =>
      window.umami.track('analysis_import', {
        entryPoint: 'notation_import',
        outcome: 'ready',
        platform: 'web',
      }),
    );
    const event = await custom;
    expect(event.status()).toBe(200);
    expect(event.request().headers()['x-umami-cache']).toBe(cache);

    const denied = async (value?: string) => {
      const response = await request.post(collector, {
        headers: {
          ...(value ? { origin: value } : {}),
          'x-umami-cache': cache,
          'x-umami-website-id': website,
          'x-umami-hostname': '127.0.0.1',
        },
        data: {
          type: 'event',
          payload: {
            website,
            hostname: '127.0.0.1',
            url: '/blocked',
            data: { platform: 'iOS' },
          },
        },
      });
      expect(response.status(), value).toBe(403);
      expect(response.headers()['access-control-allow-origin']).toBeUndefined();
    };
    for (const other of [
      'null',
      '*',
      'https://apps.apple.com',
      'http://127.0.0.1:8080',
      `${publicOrigin}.invalid`,
      `https://www.${website}.example`,
      `https://preview.${website}.example`,
      `http://${website}.example`,
      `${publicOrigin}:444`,
    ]) {
      expect(
        (await preflight(other)).headers()['access-control-allow-origin'],
        other,
      ).toBeUndefined();
      await denied(other);
    }
    await denied();
    const otherApp = randomUUID();
    const otherProperty = await request.post('/api/websites', {
      headers,
      data: { id: otherApp, name: 'Unlisted app', domain: 'app.ios' },
    });
    expect(otherProperty.status()).toBe(200);
    try {
      const wrongProperty = await request.post(collector, {
        headers: { origin, 'x-umami-cache': cache, 'x-umami-website-id': website },
        data: { type: 'event', payload: { website: otherApp, hostname: '127.0.0.1', url: '/' } },
      });
      expect(wrongProperty.status()).toBe(403);
      expect(wrongProperty.headers()['access-control-allow-origin']).toBeUndefined();
    } finally {
      await deleteWebsite(request, auth, otherApp);
    }
    await configure([]);
    await denied(origin);
    expect(
      (await preflight(publicOrigin)).headers()['access-control-allow-origin'],
    ).toBeUndefined();

    const native = await request.post('/v2/', {
      data: [
        {
          appID: website,
          clientUser: 'a'.repeat(64),
          type: 'TelemetryDeck.Navigation.pathChanged',
          payload: {
            platform: 'iOS',
            'TelemetryDeck.Navigation.destinationPath': '/native',
          },
        },
      ],
    });
    expect(await native.json()).toEqual({ accepted: 1, rejected: 0, dropped: 0 });
    const metrics = async (type: string, epf0?: string) => {
      const response = await request.get(`${api}/metrics`, {
        headers,
        params: { startAt, endAt: Date.now() + 1000, type, ...(epf0 && { epf0 }) },
      });
      expect(response.status()).toBe(200);
      return response.json();
    };
    expect(await metrics('event')).toEqual([{ x: 'analysis_import', y: 1 }]);
    const paths = await metrics('path');
    expect(paths).toHaveLength(2);
    expect(paths).toEqual(
      expect.arrayContaining([
        { x: '/opening', y: 1 },
        { x: '/native', y: 1 },
      ]),
    );
    if (process.env.UMAMI_TEST_DB !== 'clickhouse') {
      expect(await metrics('path', '1.eq.platform.web')).toEqual([{ x: '/opening', y: 1 }]);
      expect(await metrics('path', '1.eq.platform.iOS')).toEqual([{ x: '/native', y: 1 }]);
    }
    const property = await request.get(api, { headers });
    expect(await property.json()).toMatchObject({ id: website, domain });
  } finally {
    await server[Symbol.asyncDispose]();
    await deleteWebsite(request, auth, website);
  }
});
