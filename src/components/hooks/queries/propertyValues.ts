import { hashKey, type QueryClient } from '@tanstack/react-query';
import type { useApi } from '@/components/hooks/useApi';
import { getClientAuthToken } from '@/lib/client';
import { FIELD_LENGTH, MAX_EVENT_VALUE_PROPERTIES } from '@/lib/constants';
import { getQueryString } from '@/lib/url';
import { useApp } from '@/store/app';

type Row = { propertyName?: string; value: string | null; total: number };
type Batch = {
  controller: AbortController;
  requests: Map<AbortSignal, string>;
  result: Promise<{ rows: Row[]; grouped: boolean }>;
  length: number;
};

// Only collect queries started in the same turn. React Query owns each property's cache.
const pending = new WeakMap<QueryClient, Map<string, Batch>>();

export async function propertyValues(
  client: QueryClient,
  get: ReturnType<typeof useApi>['get'],
  path: string,
  params: object,
  propertyName: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (propertyName.includes('\0') || [...propertyName].length > FIELD_LENGTH.dataKey) {
    throw Object.assign(new Error('Invalid property name'), { status: 400 });
  }
  const batchKey = () => {
    const { user, share, shareToken } = useApp.getState();
    return hashKey([
      path,
      params,
      user?.id,
      getClientAuthToken(),
      share?.shareId,
      shareToken?.token,
    ]);
  };
  const key = batchKey();
  const groups = pending.get(client) ?? new Map<string, Batch>();
  pending.set(client, groups);
  // Leave room below common 8 KiB request-line limits for the API prefix and parameter names.
  const length = new URLSearchParams({ k: JSON.stringify(propertyName) }).toString().length + 3;
  let batch = groups.get(key);
  if (
    !batch?.requests.size ||
    batch.requests.size >= MAX_EVENT_VALUE_PROPERTIES ||
    batch.length + length > 7000
  ) {
    const requests = new Map<AbortSignal, string>();
    const controller = new AbortController();
    const result = Promise.resolve().then(async () => {
      if (groups.get(key)?.requests === requests) groups.delete(key);
      controller.signal.throwIfAborted();
      if (key !== batchKey()) {
        throw new DOMException('Authorization changed', 'AbortError');
      }
      const [first, ...others] = new Set(requests.values());
      const grouped = others.length > 0;
      const rows: Row[] = await get(
        path,
        {
          ...params,
          propertyName: first,
          ...(grouped && { additionalPropertyNames: JSON.stringify(others) }),
        },
        undefined,
        controller.signal,
      );
      if (
        !Array.isArray(rows) ||
        (grouped && rows.some(row => typeof row?.propertyName !== 'string'))
      ) {
        throw new Error('Invalid property breakdown response');
      }
      return { rows, grouped };
    });
    batch = { requests, controller, result, length: path.length + getQueryString(params).length };
    groups.set(key, batch);
  }
  batch.length += length;
  const { requests, controller, result } = batch;
  requests.set(signal, propertyName);
  const cancel = () => {
    requests.delete(signal);
    if (!requests.size) controller.abort();
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const { rows, grouped } = await result;
    signal.throwIfAborted();
    const values = grouped ? rows.filter(row => row.propertyName === propertyName) : rows;
    if (
      values.some(
        row =>
          !row ||
          (row.value !== null && typeof row.value !== 'string') ||
          !Number.isFinite(row.total),
      )
    ) {
      throw new Error('Invalid property breakdown values');
    }
    return grouped ? values.map(({ value, total }) => ({ value, total })) : values;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
