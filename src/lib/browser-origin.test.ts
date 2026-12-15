import { expect, test } from 'vitest';
import { normalizeBrowserOrigin } from './browser-origin';

test('serializes only the supplied HTTP(S) origin using its effective port', () => {
  expect(normalizeBrowserOrigin(' HTTPS://Chaal.Example:443/ ')).toBe('https://chaal.example');
  expect(normalizeBrowserOrigin('http://example.com:80')).toBe('http://example.com');
  expect(normalizeBrowserOrigin('https://example.com:8443')).toBe('https://example.com:8443');
  expect(normalizeBrowserOrigin('http://[::1]:3000/')).toBe('http://[::1]:3000');
  expect(normalizeBrowserOrigin('https://bücher.de')).toBe('https://xn--bcher-kva.de');
});

test('rejects non-origins before URL parsing can silently repair them', () => {
  for (const input of [
    'null',
    '*',
    'example.com',
    'ftp://example.com',
    'https:///example.com',
    'https://*.example.com',
    'https://%2a.example.com',
    'https://example.com/path/..',
    'https://example.com?',
    'https://example.com/#',
    'https://user:pass@example.com',
    'https://@example.com',
    'https://example.com:',
    'https://example.com:65536',
    'https://example..com',
    'https://bad\\host',
    'https://ex\nample.com',
  ]) {
    expect(normalizeBrowserOrigin(input), input).toBeNull();
  }
});
