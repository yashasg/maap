import { renderHook } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { getClientAuthToken } from '@/lib/client';
import { SHARE_CONTEXT_HEADER, SHARE_TOKEN_HEADER } from '@/lib/constants';
import { httpGet } from '@/lib/fetch';
import { useApi } from './useApi';

const state = vi.hoisted(() => ({ share: null, shareToken: null }));
vi.mock('@/store/app', () => ({
  useApp: (selector: (state: object) => unknown) => selector(state),
}));
vi.mock('@/lib/client', () => ({ getClientAuthToken: vi.fn() }));
vi.mock('@/lib/fetch', () => ({
  httpGet: vi.fn(async () => ({ ok: true, data: {} })),
  httpPost: vi.fn(),
  httpPut: vi.fn(),
  httpPatch: vi.fn(),
  httpDelete: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  state.share = state.shareToken = null;
});

test('updates GET headers when entering a share without remounting', async () => {
  const { result, rerender } = renderHook(() => useApi());
  state.share = { shareId: 'share' };
  state.shareToken = { token: 'share-token' };
  rerender();
  await result.current.get('/values');
  expect(vi.mocked(httpGet).mock.calls[0][2]).toMatchObject({
    [SHARE_TOKEN_HEADER]: 'share-token',
    [SHARE_CONTEXT_HEADER]: '1',
  });
});

test('sends the current auth token from callbacks created before it changed', async () => {
  // Changing the password swaps the token while the dashboard stays mounted. Requests from
  // already-rendered components must use the new token, or the old one gets them a 401.
  vi.mocked(getClientAuthToken).mockReturnValue('old-token');
  const { get } = renderHook(() => useApi()).result.current;

  vi.mocked(getClientAuthToken).mockReturnValue('new-token');
  await get('/me');

  expect(httpGet).toHaveBeenCalledWith(
    expect.any(String),
    {},
    expect.objectContaining({ authorization: 'Bearer new-token' }),
    undefined,
  );
});

test('rejects empty non-OK responses with the HTTP status and no error code', async () => {
  vi.mocked(httpGet).mockResolvedValueOnce({ ok: false, status: 500, data: undefined });
  const { get } = renderHook(() => useApi()).result.current;

  await expect(get('/auth/login')).rejects.toMatchObject({
    message: '',
    code: undefined,
    status: 500,
  });
});
