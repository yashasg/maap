import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import {
  useWorkspaceAppCount,
  useWorkspaceCardMetrics,
  useWorkspaceFolders,
} from './useWorkspaceHome';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@/components/hooks/useApi', async () => {
  const { useMutation, useQuery } = await import('@tanstack/react-query');

  return {
    useApi: () => ({
      get: mocks.get,
      put: mocks.put,
      post: mocks.post,
      useMutation,
      useQuery,
    }),
  };
});

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.post.mockReset();
});

test('reads the unfiltered total once per search scope, including deep links', async () => {
  mocks.get.mockResolvedValue({ count: 700 });
  const { result, rerender } = renderHook(
    ({ search }) => useWorkspaceAppCount('owner', 'team', !!search),
    { wrapper: createWrapper(), initialProps: { search: 'a' } },
  );
  await waitFor(() => expect(result.current.data).toBe(700));
  rerender({ search: 'alpha' });
  expect(mocks.get).toHaveBeenCalledExactlyOnceWith('/teams/team/websites', { pageSize: 1 });
});

test('bounds scoped moves, reports only failures and refreshes the folder list once', async () => {
  mocks.get.mockResolvedValue({ folders: [], assignments: [] });
  let active = 0;
  let maxActive = 0;
  const pending = new Map<string, { resolve: () => void; reject: (error: Error) => void }>();
  mocks.put.mockImplementation(
    (_path: string, { websiteId }: { websiteId: string }) =>
      new Promise<void>((resolve, reject) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        pending.set(websiteId, {
          resolve: () => {
            active -= 1;
            resolve();
          },
          reject: error => {
            active -= 1;
            reject(error);
          },
        });
      }),
  );
  const { result } = renderHook(() => useWorkspaceFolders('team'), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));

  const moves = Array.from({ length: 6 }, (_, index) => ({
    websiteId: String.fromCharCode(97 + index),
    folderId: index % 2 ? 'folder' : null,
  }));
  const move = result.current.moveWebsites(moves);
  await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(4));
  pending.get('a')?.resolve();
  pending.get('b')?.reject(new Error('Move denied'));
  await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(6));
  for (const websiteId of ['c', 'd', 'e', 'f']) {
    pending.get(websiteId)?.resolve();
  }
  await expect(move).resolves.toEqual([moves[1]]);
  expect(maxActive).toBe(4);
  expect(mocks.put.mock.calls).toEqual(
    moves.map(({ websiteId, folderId }) => [
      '/workspace-folders',
      { teamId: 'team', websiteId, folderId },
    ]),
  );
  expect(mocks.get).toHaveBeenCalledTimes(2);
});

test('loads card metrics in backend-sized batches', async () => {
  mocks.post.mockImplementation(async (_path: string, body: { websiteIds: string[] }) => ({
    data: body.websiteIds.map(websiteId => ({ websiteId, users: 1, errors: 0 })),
  }));
  const websiteIds = Array.from({ length: 45 }, (_, index) => `website-${index}`);
  const { result } = renderHook(
    () =>
      useWorkspaceCardMetrics({
        websiteIds,
        startAt: 1,
        endAt: 2,
        testMode: false,
      }),
    { wrapper: createWrapper() },
  );

  await waitFor(() => expect(result.current.data?.data).toHaveLength(45));

  expect(mocks.post).toHaveBeenCalledTimes(3);
  expect(mocks.post.mock.calls.map(([, body]) => body.websiteIds.length)).toEqual([20, 20, 5]);
});

test('keeps successful card metrics and retries only the failed batch', async () => {
  const websiteIds = Array.from({ length: 500 }, (_, index) => `website-${index}`);
  mocks.post.mockImplementation(async (_path, { websiteIds }: { websiteIds: string[] }) => {
    if (mocks.post.mock.calls.length === 13) {
      throw Object.assign(new Error('Service unavailable'), { status: 503 });
    }
    return { data: websiteIds.map(websiteId => ({ websiteId, users: 1, errors: 0 })) };
  });
  const { result, rerender } = renderHook(useWorkspaceCardMetrics, {
    wrapper: createWrapper(),
    initialProps: { websiteIds, startAt: 1, endAt: 2, testMode: false },
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  rerender({ websiteIds: [...websiteIds].reverse(), startAt: 1, endAt: 2, testMode: false });
  expect(mocks.post).toHaveBeenCalledTimes(25);
  const failed = mocks.post.mock.calls[12];
  const available = websiteIds.filter(id => !failed[1].websiteIds.includes(id));
  expect(result.current.data?.data.map(row => row.websiteId).sort()).toEqual(available.sort());

  const retry = Promise.withResolvers();
  mocks.post.mockReturnValueOnce(retry.promise);
  const pending = result.current.refetch();
  await waitFor(() => expect(result.current.isFetching).toBe(true));
  expect(result.current.data?.data).toHaveLength(480);
  retry.resolve({
    data: failed[1].websiteIds.map(websiteId => ({ websiteId, users: 2, errors: 0 })),
  });
  await pending;
  await waitFor(() => expect(result.current.data?.data).toHaveLength(500));
  expect(result.current.isError).toBe(false);
  expect(mocks.post).toHaveBeenCalledTimes(26);
  expect(mocks.post.mock.calls[25]).toEqual(failed);
});

test.each([
  { testMode: true },
  { teamId: 'team' },
  { startAt: 0 },
  { endAt: 3 },
  { websiteIds: ['website-2'] },
])('clears old card metrics while loading a new scope: %o', async change => {
  const scope = { websiteIds: ['website-1'], startAt: 1, endAt: 2, testMode: false };
  mocks.post.mockResolvedValueOnce({ data: [{ websiteId: 'website-1', users: 8, errors: 0 }] });
  const { result, rerender } = renderHook(useWorkspaceCardMetrics, {
    wrapper: createWrapper(),
    initialProps: scope,
  });

  await waitFor(() => expect(result.current.data?.data[0].users).toBe(8));
  mocks.post.mockResolvedValueOnce({ data: [] });
  rerender({ ...scope, ...change });
  expect(result.current.isPending).toBe(true);
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data?.data).toEqual([]));
  expect(mocks.post).toHaveBeenLastCalledWith('/websites/card-metrics', { ...scope, ...change });
});

test('disables metrics and drops retries for empty or invalid scopes', async () => {
  const scope = { websiteIds: ['website-1'], startAt: 1, endAt: 2, testMode: false };
  mocks.post.mockRejectedValue(new Error('Service unavailable'));
  const { result, rerender } = renderHook(useWorkspaceCardMetrics, {
    wrapper: createWrapper(),
    initialProps: scope,
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  for (const change of [{ websiteIds: [] }, { startAt: NaN }, { endAt: Infinity }, { endAt: 0 }]) {
    rerender({ ...scope, ...change });
    expect(result.current.isError).toBe(false);
    expect(result.current.isFetching).toBe(false);
    expect(result.current.data).toBeUndefined();
    await result.current.refetch();
  }
  expect(mocks.post).toHaveBeenCalledTimes(1);
});
