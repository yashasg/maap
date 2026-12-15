import { buildPath } from '@/lib/url';

export interface ErrorResponse {
  error: {
    status: number;
    message: string;
    code?: string;
  };
}

export interface FetchResponse {
  ok: boolean;
  status: number;
  data?: any;
  error?: ErrorResponse;
}

export async function request(
  method: string,
  url: string,
  body?: string,
  headers: object = {},
  signal?: AbortSignal,
): Promise<FetchResponse> {
  return fetch(url, {
    method,
    signal,
    cache: 'no-cache',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...headers,
    },
    body,
  }).then(async res => {
    const data = await res.json().catch(() => {
      signal?.throwIfAborted();
      return undefined;
    });

    return {
      ok: res.ok,
      status: res.status,
      data,
    };
  });
}

export async function httpGet(
  path: string,
  params: object = {},
  headers: object = {},
  signal?: AbortSignal,
) {
  return request('GET', buildPath(path, params), undefined, headers, signal);
}

export async function httpDelete(path: string, params: object = {}, headers: object = {}) {
  return request('DELETE', buildPath(path, params), undefined, headers);
}

export async function httpPost(path: string, params: object = {}, headers: object = {}) {
  return request('POST', path, JSON.stringify(params), headers);
}

export async function httpPut(path: string, params: object = {}, headers: object = {}) {
  return request('PUT', path, JSON.stringify(params), headers);
}

export async function httpPatch(path: string, params: object = {}, headers: object = {}) {
  return request('PATCH', path, JSON.stringify(params), headers);
}
