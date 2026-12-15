import { normalizeBrowserOrigin } from '@/lib/browser-origin';
import prisma from '@/lib/prisma';
import { serverError } from '@/lib/response';

type Source = { hostname?: string; url?: string };

// Origin is browser context, not authentication. Native/server SDKs omit it.
export function isAllowedCollectionOrigin(
  headers: Headers,
  domain?: string | null,
  payload: Source = {},
  listed = false,
) {
  const origin = headers.get('origin');
  if (origin === null) {
    return !['sec-fetch-site', 'x-umami-website-id', 'x-umami-hostname'].some(key =>
      headers.has(key),
    );
  }

  try {
    const normalized = normalizeBrowserOrigin(origin);
    if (!normalized) return false;
    const source = new URL(normalized);
    if (listed) {
      return (
        (!payload.hostname ||
          new URL(`${source.protocol}//${payload.hostname}`).hostname === source.hostname) &&
        (!payload.url || new URL(payload.url, source).origin === normalized)
      );
    }
    if (!domain) return false;
    const hostname = (url: URL) => url.hostname.replace(/^www\./, '').replace(/\.$/, '');
    const registered = new URL(domain.includes('://') ? domain : `https://${domain}`);
    const expected = hostname(registered);
    if (/^(app\.(ios|macos|android)|(apps|itunes)\.apple\.com|play\.google\.com)$/.test(expected)) {
      return false;
    }
    return (
      hostname(source) === expected &&
      (!payload.hostname || hostname(new URL(`https://${payload.hostname}`)) === expected) &&
      (!payload.url || hostname(new URL(payload.url, source)) === expected)
    );
  } catch {
    return false;
  }
}

// OPTIONS carries header names, not values. Only a POST can bind the origin to a property.
export async function collectionOrigin(headers: Headers, websiteId?: string, payload?: Source) {
  const raw = headers.get('origin');
  if (raw === null) return isAllowedCollectionOrigin(headers) ? 'native' : null;
  const origin = normalizeBrowserOrigin(raw);
  if (!origin) return null;
  const host = new URL(origin).hostname.replace(/^www\./, '').replace(/\.$/, '');
  // The hostname narrows legacy URL candidates only; parse each before granting CORS.
  const websites: { domain: string | null; listed: boolean }[] = await prisma.writeRawQuery(
    `SELECT DISTINCT w.domain, o.origin IS NOT NULL AS listed
     FROM website w
     LEFT JOIN website_browser_origin o ON o.website_id = w.website_id AND o.origin = {{origin}}
     LEFT JOIN team t ON t.team_id = w.team_id
     WHERE w.deleted_at IS NULL AND t.deleted_at IS NULL
       AND (w.website_id = {{websiteId::uuid}} OR ({{websiteId::uuid}} IS NULL AND (
         o.origin IS NOT NULL OR strpos(lower(w.domain), {{host}}) > 0
       )))`,
    { websiteId: websiteId ?? null, origin, host },
  );
  if (!websites.length) return 'missing';
  for (const { domain, listed } of websites) {
    if (isAllowedCollectionOrigin(headers, domain, payload, listed))
      return listed ? 'listed' : 'website';
  }
  return null;
}

export function collectionCors(request: Request, response: Response, approved = false) {
  const { headers } = response;
  headers.append('Vary', 'Origin');
  headers.set('Cache-Control', 'no-cache');
  const origin = request.headers.get('origin');
  if (approved && origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set(
      'Access-Control-Allow-Headers',
      'Content-Type, x-umami-cache, x-umami-website-id, x-umami-hostname',
    );
    headers.set('Access-Control-Max-Age', process.env.CORS_MAX_AGE || '86400');
  }
  return response;
}

export async function unscopedCors(request: Request, response: Response) {
  try {
    const source = await collectionOrigin(request.headers);
    return collectionCors(request, response, source === 'listed' || source === 'website');
  } catch (error) {
    return collectionCors(request, serverError(error));
  }
}

export function collectionPreflight(request: Request) {
  return unscopedCors(request, new Response(null, { status: 204 }));
}
