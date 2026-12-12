import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { WebsiteContext, WebsiteProvider } from '@/app/(main)/websites/WebsiteProvider';
import { touch } from '@/components/hooks/useModified';
import { createTestQueryClient, render, screen } from '@/test/render';
import { useWebsiteQuery } from './useWebsiteQuery';

const mockGet = vi.fn();

vi.mock('../useApi', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  return {
    useApi: () => ({
      get: mockGet,
      useQuery,
    }),
  };
});

const websiteA = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'App A', domain: 'ios.app.a' };
const websiteB = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: 'App B', domain: 'ios.app.b' };
const websiteC = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'App C', domain: 'ios.app.c' };

beforeEach(() => {
  mockGet.mockReset();
});

test('seeds initialData from cached websites list without blocking on GET /websites/:id', () => {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(['websites', { userId: 'u1', pageSize: 100 }], {
    data: [websiteA, websiteB],
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  const { result } = renderHook(() => useWebsiteQuery(websiteB.id), { wrapper });

  expect(result.current.data).toEqual(websiteB);
  expect(result.current.isLoading).toBe(false);
  expect(mockGet).not.toHaveBeenCalled();
});

test('renders cached list data immediately and refreshes in background when stale', async () => {
  const queryClient = createTestQueryClient();
  const updatedWebsiteB = { ...websiteB, name: 'App B Refreshed' };
  mockGet.mockResolvedValue(updatedWebsiteB);

  queryClient.setQueryData(
    ['websites', { userId: 'u1' }],
    { data: [websiteB] },
    { updatedAt: Date.now() - 120_000 },
  );

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  const { result } = renderHook(() => useWebsiteQuery(websiteB.id), { wrapper });

  expect(result.current.data).toEqual(websiteB);
  expect(result.current.isLoading).toBe(false);

  await waitFor(() => expect(mockGet).toHaveBeenCalledWith(`/websites/${websiteB.id}`));
  await waitFor(() => expect(result.current.data).toEqual(updatedWebsiteB));
});

test('ignores older list cache after touch() invalidates the website', async () => {
  const queryClient = createTestQueryClient();
  const updatedWebsiteC = { ...websiteC, name: 'App C Renamed' };
  mockGet.mockResolvedValue(updatedWebsiteC);

  queryClient.setQueryData(
    ['websites', { userId: 'u1' }],
    { data: [websiteC] },
    { updatedAt: Date.now() - 5_000 },
  );

  act(() => touch(`website:${websiteC.id}`));

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  const { result } = renderHook(
    () => useWebsiteQuery(websiteC.id, { placeholderData: undefined }),
    { wrapper },
  );

  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data).toEqual(updatedWebsiteC));
});

test('WebsiteProvider does not leak previous website into an uncached app switch', () => {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(['website', { websiteId: websiteA.id, modified: undefined }], websiteA);
  mockGet.mockReturnValue(new Promise(() => {}));

  const Consumer = () => (
    <WebsiteContext.Consumer>{site => <span>{site?.name}</span>}</WebsiteContext.Consumer>
  );

  const { rerender } = render(
    <WebsiteProvider websiteId={websiteA.id}>
      <Consumer />
    </WebsiteProvider>,
    { queryClient },
  );
  expect(screen.getByText('App A')).toBeVisible();

  rerender(
    <WebsiteProvider websiteId={websiteB.id}>
      <Consumer />
    </WebsiteProvider>,
  );
  expect(screen.queryByText('App A')).not.toBeInTheDocument();
});
