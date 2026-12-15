import {
  getRedirectUrl,
  unstable_getResponseFromNextConfig,
} from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
});

test('Docker applies public API headers only after resolving runtime collection aliases', async () => {
  vi.stubEnv('MAAP_DOCKER_PROXY', '1');
  vi.resetModules();
  const { default: nextConfig } = await import('../../next.config');
  const url = 'https://collector.example/api/runtime-alias';
  const response = await unstable_getResponseFromNextConfig({ url, nextConfig });
  expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);

  vi.stubEnv('COLLECT_API_ENDPOINT', '/api/runtime-alias');
  const { default: proxy } = await import('../../docker/proxy');
  for (const path of ['runtime-alias', 'send', 'record', 'batch']) {
    const result = proxy(new NextRequest(`https://collector.example/api/${path}`));
    expect(result.headers.has('Access-Control-Allow-Origin'), path).toBe(false);
  }
  const api = proxy(new NextRequest('https://collector.example/api/me'));
  expect(api.headers.get('Access-Control-Allow-Origin')).toBe('*');
});

test.each(['', '/analytics'])(
  'keeps SDK preflights direct and dashboard redirects unchanged with base path %j',
  async basePath => {
    vi.stubEnv('BASE_PATH', basePath);
    vi.stubEnv('API_URL', '/metrics');
    vi.stubEnv('COLLECT_API_ENDPOINT', '/api/custom-collect');
    const responseForPath = async (path: string) => {
      // Next's route loader mutates patterns when applying the base path.
      vi.resetModules();
      const { default: nextConfig } = await import('../../next.config');
      return unstable_getResponseFromNextConfig({
        url: `https://collector.example${basePath}${path}`,
        nextConfig,
      });
    };

    for (const path of [
      '/v2',
      '/v2/',
      '/v2/namespace/browser',
      '/v2/namespace/browser/',
      '/api/send',
      '/api/batch',
      '/api/record',
      '/api/custom-collect',
      '/metrics/send',
    ]) {
      const response = await responseForPath(path);
      expect(response.status, path).toBe(200);
      expect(getRedirectUrl(response), path).toBeNull();
      expect(response.headers.get('Access-Control-Allow-Origin'), path).toBeNull();
    }
    expect((await responseForPath('/api/me')).headers.get('Access-Control-Allow-Origin')).toBe('*');

    for (const path of ['/login/', '/websites/', '/v20/', ...(basePath ? ['/'] : [])]) {
      const response = await responseForPath(path);
      expect(response.status, path).toBe(308);
      expect(getRedirectUrl(response)).toBe(
        `https://collector.example${basePath}${path.slice(0, -1)}`,
      );
    }
  },
);
