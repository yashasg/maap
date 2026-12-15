import { expect, test, vi } from 'vitest';
import { isAllowedCollectionOrigin } from './collection-origin';

vi.mock('@/lib/prisma', () => ({ default: {} }));

test('store URLs and native placeholders are not web registrations', () => {
  const headers = new Headers({ origin: 'https://apps.apple.com' });
  expect(isAllowedCollectionOrigin(headers, 'https://apps.apple.com/app/id123')).toBe(false);
  headers.set('origin', 'https://app.ios');
  expect(isAllowedCollectionOrigin(headers, 'app.ios')).toBe(false);
  headers.delete('origin');
  // Node's fetch sets Sec-Fetch-Mode even on server-to-server requests.
  headers.set('sec-fetch-mode', 'cors');
  expect(isAllowedCollectionOrigin(headers, 'app.ios')).toBe(true);
  headers.set('x-umami-hostname', 'app.ios');
  expect(isAllowedCollectionOrigin(headers, 'app.ios')).toBe(false);
});

test('requires the registered browser hostname, allowing www but not arbitrary subdomains', () => {
  const allowed = (origin: string, payload = {}, domain: string | null = 'kashiworks.com') =>
    isAllowedCollectionOrigin(new Headers({ origin }), domain, payload);

  expect(allowed('https://kashiworks.com')).toBe(true);
  expect(allowed('https://WWW.KASHIWORKS.COM:8443', { url: '/products' })).toBe(true);
  for (const origin of [
    'https://maap.kashiworks.com',
    'https://kashiworks.com.evil.example',
    'https://evil.example',
    'null',
    '',
    'file:///tmp/page',
    'https://user@kashiworks.com',
    'https://kashiworks.com/path',
  ]) {
    expect(allowed(origin), origin).toBe(false);
  }
  expect(allowed('https://kashiworks.com', {}, null)).toBe(false);
  expect(allowed('https://kashiworks.com', { hostname: 'maap.kashiworks.com' })).toBe(false);
  expect(allowed('https://kashiworks.com', { url: '//maap.kashiworks.com/' })).toBe(false);
  expect(allowed('https://kashiworks.com', { url: 'https://maap.kashiworks.com/' })).toBe(false);
  expect(isAllowedCollectionOrigin(new Headers(), 'app.ios', { hostname: 'app.ios' })).toBe(true);
});
