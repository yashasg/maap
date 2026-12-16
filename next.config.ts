import 'dotenv/config';
import { cpSync, readFileSync } from 'node:fs';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from 'next/constants';
import createNextIntlPlugin from 'next-intl/plugin';
import pkg from './package.json' with { type: 'json' };
import { publicApiHeaders } from './src/lib/cors';
import { getContentSecurityPolicy } from './src/lib/csp';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const TRACKER_SCRIPT = '/script.js';
const RECORDER_SCRIPT = '/recorder.js';

const isProd = process.env.NODE_ENV === 'production';
const isVercel = Boolean(process.env.VERCEL);

const apiUrl = process.env.API_URL || '';
const basePath = process.env.BASE_PATH || '';
const cloudMode = process.env.CLOUD_MODE || '';
const cloudUrl = process.env.CLOUD_URL || '';
const collectApiEndpoint = process.env.COLLECT_API_ENDPOINT || '';
const defaultCurrency = process.env.DEFAULT_CURRENCY || '';
const defaultLocale = process.env.DEFAULT_LOCALE || '';
const forceSSL = process.env.FORCE_SSL || '';
const trackerScriptName = process.env.TRACKER_SCRIPT_NAME || '';
const trackerScriptURL = process.env.TRACKER_SCRIPT_URL || '';
const selfTrack = process.env.UMAMI_SELF_TRACK || '';
const selfRecord = process.env.UMAMI_SELF_RECORD || '';

function isRelativeUrl(url: string) {
  return Boolean(url && !/^https?:\/\//i.test(url));
}

function normalizePath(url: string) {
  return `/${url.replace(/^\/+|\/+$/g, '')}`;
}

const defaultHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    key: 'Content-Security-Policy',
    value: getContentSecurityPolicy(),
  },
];

if (forceSSL) {
  defaultHeaders.push({
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  });
}

const trackerHeaders = [
  {
    key: 'Access-Control-Allow-Origin',
    value: '*',
  },
  {
    key: 'Cache-Control',
    value: 'public, max-age=86400, must-revalidate',
  },
];

const apiHeaders = Object.entries(publicApiHeaders).map(([key, value]) => ({ key, value }));

// Collectors set property-specific CORS in the handler, including on rewrites.
function publicApiSource(prefix: string) {
  const excluded = ['send', 'batch', 'record'];
  if (collectApiEndpoint.startsWith(`${prefix}/`)) {
    excluded.push(
      collectApiEndpoint.slice(prefix.length + 1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    );
  }
  return `${prefix}/:path((?!(?:${excluded.join('|')})/?$).*)`;
}

const headers = [
  {
    source: '/:path*',
    headers: defaultHeaders,
  },
];

// Docker only knows the custom collector path at runtime, after static headers run.
if (!process.env.MAAP_DOCKER_PROXY) {
  headers.push({ source: publicApiSource('/api'), headers: apiHeaders });
}

if (isProd) {
  headers.push({
    source: TRACKER_SCRIPT,
    headers: trackerHeaders,
  });
  headers.push({
    source: RECORDER_SCRIPT,
    headers: trackerHeaders,
  });
}

const rewrites = [];

if (trackerScriptURL) {
  rewrites.push({
    source: TRACKER_SCRIPT,
    destination: trackerScriptURL,
  });
}

if (collectApiEndpoint) {
  rewrites.push({
    source: collectApiEndpoint,
    destination: '/api/send',
  });
}

if (isRelativeUrl(apiUrl)) {
  const normalizedApiUrl = normalizePath(apiUrl);

  if (normalizedApiUrl !== '/' && normalizedApiUrl !== '/api') {
    headers.push({
      source: publicApiSource(normalizedApiUrl),
      headers: apiHeaders,
    });

    rewrites.push({
      source: `${normalizedApiUrl}/:path*`,
      destination: '/api/:path*',
    });
  }
}

const redirects = [
  // Browser preflights cannot follow the SDK's trailing-slash redirect.
  // Keep normal URL canonicalization everywhere except the /v2 collector.
  {
    source: '/:path((?!v2(?:/|$)).+)/',
    destination: '/:path',
    permanent: true,
  },
  ...(basePath
    ? [
        {
          source: `${basePath}/`,
          destination: basePath,
          permanent: true,
          basePath: false as const,
        },
      ]
    : []),
  {
    source: '/teams/:id/dashboard/edit',
    destination: '/dashboard/edit',
    permanent: false,
  },
  {
    source: '/teams/:id/dashboard',
    destination: '/dashboard',
    permanent: false,
  },
  {
    source: '/settings',
    destination: '/settings/preferences',
    permanent: false,
  },
  {
    source: '/teams/:id',
    destination: '/teams/:id/websites',
    permanent: false,
  },
  {
    source: '/teams/:id/settings',
    destination: '/teams/:id/settings/preferences',
    permanent: false,
  },
  {
    source: '/admin',
    destination: '/admin/users',
    permanent: false,
  },
];

// Adding rewrites + headers for all alternative tracker script names.
if (trackerScriptName) {
  const names = trackerScriptName?.split(',').map(name => name.trim());

  if (names) {
    names.forEach(name => {
      const normalizedSource = `/${name.replace(/^\/+/, '')}`;

      rewrites.push({
        source: normalizedSource,
        destination: TRACKER_SCRIPT,
      });

      headers.push({
        source: normalizedSource,
        headers: trackerHeaders,
      });
    });
  }
}

if (isProd && cloudMode) {
  rewrites.push({
    source: '/script.js',
    destination: 'https://cloud.umami.is/script.js',
  });
}

/** @type {import('next').NextConfig} */
const config = withNextIntl({
  skipTrailingSlashRedirect: true,
  reactStrictMode: false,
  devIndicators: {
    position: 'bottom-right',
  },
  env: {
    apiUrl,
    basePath,
    cloudMode,
    cloudUrl,
    currentVersion: pkg.version,
    defaultCurrency,
    defaultLocale,
    selfTrack,
    selfRecord,
  },
  basePath,
  output: isVercel ? undefined : 'standalone',
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    agentUpgrade: 'security',
    useTypeScriptCli: true,
  },
  async headers() {
    return headers;
  },
  async rewrites() {
    return [
      ...rewrites,
      // Preserve legacy report requests outside the published API contract.
      {
        source: '/api/reports/:path*',
        destination: '/compat/api/reports/:path*',
      },
      {
        source: '/api/websites/:websiteId/reports',
        destination: '/compat/api/websites/:websiteId/reports',
      },
      {
        source: '/telemetry.js',
        destination: '/api/scripts/telemetry',
      },
      {
        source: '/teams/:teamId/:path*',
        destination: '/:path*',
      },
    ];
  },
  async redirects() {
    return [...redirects];
  },
});

export default function (phase: string) {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  if (!dev && phase !== PHASE_PRODUCTION_BUILD) return config;

  const icons = 'public/grafana/img/icons';
  cpSync('node_modules/@grafana/ui/dist/public/img/icons', icons, { recursive: true });
  // Grafana 13.4 ships the animated Spinner component but omits its SVG.
  cpSync(`${icons}/unicons/sync.svg`, `${icons}/unicons/spinner.svg`);
  const grafanaCloseIcon = readFileSync(`${icons}/unicons/times.svg`, 'utf8');
  const grafanaSubmenuIcon = readFileSync(`${icons}/unicons/angle-right.svg`, 'utf8');
  return {
    ...config,
    env: { ...config.env, grafanaCloseIcon, grafanaSubmenuIcon },
    ...(dev && { pageExtensions: ['dev.tsx', 'tsx', 'ts', 'jsx', 'js'] }),
  };
}
