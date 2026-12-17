import { runInNewContext } from 'node:vm';
import { afterEach, expect, test, vi } from 'vitest';
import { CURRENT_VERSION, TELEMETRY_PIXEL } from '@/lib/constants';
import { GET } from './route';

afterEach(() => {
  vi.unstubAllEnvs();
});

test('the production telemetry pixel has an empty alternative and keeps its version', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('DISABLE_TELEMETRY', '');
  vi.stubEnv('PRIVATE_MODE', '');
  const page = document.implementation.createHTMLDocument();
  runInNewContext(await (await GET()).text(), { document: page });
  expect(page.images[0].getAttribute('alt')).toBe('');
  expect(page.images[0].getAttribute('src')).toBe(`${TELEMETRY_PIXEL}?v=${CURRENT_VERSION}`);
});
