import { afterEach, expect, test, vi } from 'vitest';
import { request } from './fetch';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('returns undefined data instead of throwing when a 500 response has an empty body', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 500 })),
  );

  await expect(request('POST', '/api/auth/login', '{}')).resolves.toEqual({
    ok: false,
    status: 500,
    data: undefined,
  });
});

test('returns undefined data when a proxy returns non-JSON HTML', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('<html>502 Bad Gateway</html>', { status: 502 })),
  );

  await expect(request('GET', '/api/me')).resolves.toEqual({
    ok: false,
    status: 502,
    data: undefined,
  });
});

test('parses JSON bodies on normal responses', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ ok: true }, { status: 200 })),
  );

  await expect(request('GET', '/api/heartbeat')).resolves.toEqual({
    ok: true,
    status: 200,
    data: { ok: true },
  });
});
