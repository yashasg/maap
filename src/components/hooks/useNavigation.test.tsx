import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, test, vi } from 'vitest';
import { getTestRouter, setTestUrl } from '@/test/navigation';
import { SpaNavigationContext, useNavigation } from './useNavigation';

const teamId = '11111111-1111-4111-8111-111111111111';
const websiteA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const websiteB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const entityId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const root = `/teams/${teamId}/websites/${websiteA}`;

const wrapper = ({ children }: { children: ReactNode }) => (
  <SpaNavigationContext.Provider value={true}>{children}</SpaNavigationContext.Provider>
);

test('static-shell report links, cross-app switches, and query changes use history, not RSC navigation', () => {
  setTestUrl(`${root}/app-reports/recent-events?testMode=true`);
  const push = vi.spyOn(window.history, 'pushState');
  const replace = vi.spyOn(window.history, 'replaceState');
  const { result } = renderHook(useNavigation, { wrapper });

  act(() => result.current.router.push(result.current.updateParams({ page: 2 })));
  expect(window.location.search).toBe('?testMode=true&page=2');
  expect(push).toHaveBeenCalledTimes(1);

  act(() => result.current.router.push(`/websites/${websiteB}`));
  expect(window.location.pathname).toBe(`/websites/${websiteB}`);
  expect(push).toHaveBeenCalledTimes(2);

  act(() => result.current.router.push('/websites'));
  expect(window.location.pathname).toBe('/websites');
  expect(push).toHaveBeenCalledTimes(3);

  act(() => result.current.router.replace(`${root}/app-reports/parameters?date=30day`));
  expect(window.location.pathname).toBe(`${root}/app-reports/parameters`);
  expect(replace).toHaveBeenCalledOnce();

  result.current.router.prefetch(`/teams/${teamId}/websites/${websiteB}/app-reports/devices`);
  expect(getTestRouter().push).not.toHaveBeenCalled();
  expect(getTestRouter().replace).not.toHaveBeenCalled();
  expect(getTestRouter().prefetch).not.toHaveBeenCalled();
});

test.each([
  '/websites',
  `/websites/${websiteB}`,
  `/websites/${websiteB}/app-reports/overview`,
  `/teams/${teamId}/websites`,
  `/teams/${teamId}/websites/${websiteB}`,
  `/teams/${teamId}/websites/${websiteB}/events`,
  `/links/${entityId}`,
  `/links/${entityId}/edit`,
  `/pixels/${entityId}`,
  `/pixels/${entityId}/edit`,
  `/boards/${entityId}`,
  `/boards/${entityId}/edit`,
  `/boards/${entityId}/design`,
  `/console/${entityId}`,
  `/admin/users/${entityId}`,
  `/admin/teams/${entityId}`,
  `/admin/websites/${entityId}`,
  `/settings/teams/${entityId}`,
  `/settings/websites/${entityId}`,
])('intercepts SpaRouteView route %s via history API', href => {
  setTestUrl('/websites');
  const { result } = renderHook(useNavigation, { wrapper });

  act(() => result.current.router.push(href));
  expect(window.location.pathname).toBe(href);
  expect(getTestRouter().push).not.toHaveBeenCalled();
});

test('leaves Next-rendered pages and navigation outside SpaRouteView routes alone', () => {
  setTestUrl(`${root}/events`);
  const { result } = renderHook(useNavigation, { wrapper });
  for (const href of [
    '/settings',
    '/admin/users',
    `/websites/${websiteA}-other/events`,
    `/links/${entityId}/unknown`,
    `https://example.com${root}/events`,
  ]) {
    result.current.router.push(href, { scroll: false });
    expect(getTestRouter().push).toHaveBeenLastCalledWith(href, { scroll: false });
  }
  const nextPage = renderHook(useNavigation);
  expect(nextPage.result.current.router).toBe(getTestRouter());
});

test('preserves the configured base path for local navigation without double prefixing', () => {
  vi.stubEnv('basePath', '/analytics');
  try {
    setTestUrl(`/analytics${root}/events`);
    const { result } = renderHook(useNavigation, { wrapper });
    act(() => result.current.router.push(`/teams/${teamId}/websites/${websiteB}/sessions?page=2`));
    expect(window.location.pathname).toBe(
      `/analytics/teams/${teamId}/websites/${websiteB}/sessions`,
    );
    expect(window.location.search).toBe('?page=2');
    act(() => result.current.router.replace(`/analytics${root}/events`));
    expect(window.location.pathname).toBe(`/analytics${root}/events`);
    expect(getTestRouter().push).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
