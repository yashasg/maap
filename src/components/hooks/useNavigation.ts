import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, startTransition, useCallback, useContext, useMemo } from 'react';
import { buildPath } from '@/lib/url';

export const SpaNavigationContext = createContext<boolean>(false);
export const SpaNavigationRegisterContext = createContext<(() => () => void) | null>(null);

const SPA_UUID = '[0-9a-f-]{36}';
const SPA_ROUTE_RE = new RegExp(
  `^(?:(?:/teams/${SPA_UUID})?(?:/websites(?:/${SPA_UUID}(?:/.*)?)?|/(?:links|pixels)/${SPA_UUID}(?:/edit)?|/boards/${SPA_UUID}(?:/(?:edit|design))?|/console/${SPA_UUID})|/(?:admin/(?:users|teams|websites)|settings/(?:teams|websites))/${SPA_UUID})/?$`,
  'i',
);

export function useNavigationRouter() {
  const nextRouter = useRouter();
  const spaActive = useContext(SpaNavigationContext);
  return useMemo(() => {
    const localUrl = (href: string) => {
      if (!spaActive || typeof window === 'undefined') return null;
      const basePath = process.env.basePath || '';
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return null;
      }
      if (url.origin !== window.location.origin) return null;
      const hasBasePath =
        !!basePath && (url.pathname === basePath || url.pathname.startsWith(`${basePath}/`));
      const routePath = hasBasePath ? url.pathname.slice(basePath.length) || '/' : url.pathname;
      if (!SPA_ROUTE_RE.test(routePath)) return null;
      if (basePath && !hasBasePath) url.pathname = basePath + url.pathname;
      return url;
    };
    const navigate =
      (method: 'push' | 'replace'): typeof nextRouter.push =>
      (href, options) => {
        const url = localUrl(href);
        if (!url) return nextRouter[method](href, options);
        // Rust serves this client-dispatched shell, not Next's RSC navigation endpoint.
        startTransition(() => window.history[`${method}State`](null, '', url));
      };
    return {
      localUrl,
      router: spaActive
        ? {
            ...nextRouter,
            push: navigate('push'),
            replace: navigate('replace'),
            prefetch: (...args: Parameters<typeof nextRouter.prefetch>) => {
              if (!localUrl(args[0])) nextRouter.prefetch(...args);
            },
          }
        : nextRouter,
    };
  }, [nextRouter, spaActive]);
}

export function useNavigation() {
  const { router } = useNavigationRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, teamId] = pathname.match(/\/teams\/([a-f0-9-]+)/) || [];
  const [, websiteId] = pathname.match(/\/websites\/([a-f0-9-]+)/) || [];
  const [, linkId] = pathname.match(/\/links\/([a-f0-9-]+)/) || [];
  const [, pixelId] = pathname.match(/\/pixels\/([a-f0-9-]+)/) || [];
  const [, boardId] = pathname.match(/\/boards\/([a-f0-9-]+)/) || [];
  const searchParamsString = searchParams.toString();
  const queryParams = useMemo(() => Object.fromEntries(searchParams), [searchParamsString]);

  const updateParams = useCallback(
    (params?: Record<string, string | number | undefined>) => {
      return buildPath(pathname, { ...queryParams, ...params });
    },
    [pathname, queryParams],
  );

  const replaceParams = useCallback(
    (params?: Record<string, string | number | undefined>) => {
      return buildPath(pathname, params);
    },
    [pathname],
  );

  const renderUrl = useCallback(
    (path: string, params?: Record<string, string | number | undefined> | false) => {
      return buildPath(
        teamId ? `/teams/${teamId}${path}` : path,
        params === false ? {} : { ...queryParams, ...params },
      );
    },
    [teamId, queryParams],
  );

  return {
    router,
    pathname,
    searchParams,
    query: queryParams,
    teamId,
    websiteId,
    linkId,
    pixelId,
    boardId,
    updateParams,
    replaceParams,
    renderUrl,
  };
}
