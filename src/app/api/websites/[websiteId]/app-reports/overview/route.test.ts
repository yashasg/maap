import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { canViewWebsite } from '@/permissions';
import { appOverviewResponseSchema } from '../schemas';
import { overviewQuerySchema } from './contract';
import { GET } from './route';

vi.mock('@/lib/prisma', () => ({
  default: { rawQuery: vi.fn() },
}));

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
  getQueryFilters: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canViewWebsite: vi.fn(),
}));

const rawQuery = vi.mocked(prisma.rawQuery);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T12:00:00.000Z'));
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    query: {},
    error: undefined,
  } as any);
  vi.mocked(canViewWebsite).mockResolvedValue(true);
  vi.mocked(getQueryFilters).mockResolvedValue({
    minimumDate: new Date('2026-11-20T11:30:00.000Z'),
    startDate: new Date('2026-11-20T11:30:00.000Z'),
    endDate: new Date('2026-11-21T07:59:59.999Z'),
    timezone: 'America/Los_Angeles',
    tag: 'neq.test',
  } as any);
  rawQuery.mockImplementation(async (sql, _params, name) => {
    if (name === 'getAppOverviewSummary') {
      return [{ events: 8n, totalUsers: 2n, errors: 3n, usersLastHour: 1n }];
    }
    if (name === 'getAppOverviewSummaryAndDaily') {
      return [
        {
          events: 8n,
          totalUsers: 2n,
          errors: 3n,
          usersLastHour: 1n,
          dailyUsers: [{ x: '2026-11-20', y: 2 }],
        },
      ];
    }
    if (name === 'getAppOverviewDimensions') {
      if (String(sql).includes("d.data_key = 'TelemetryDeck.SDK.name'")) {
        return [{ dimension: 'sdkName', value: 'TelemetryDeckSwift', users: 2n }];
      }
      return [
        { dimension: 'sdkName', value: 'TelemetryDeckSwift', users: 2n },
        { dimension: 'sdkVersion', value: '2.5.0', users: 2n },
        { dimension: 'appVersion', value: '1.0', users: 2n },
        { dimension: 'buildNumber', value: '100', users: 2n },
        { dimension: 'systemVersion', value: 'iOS 18.4.1', users: 2n },
      ];
    }
    return [{ day: 1, eligibleUsers: 2n, returningUsers: 1n, percentage: '50.0' }];
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('uses an actual rolling hour and returns distinct SDK identity metrics', async () => {
  const response = await GET(
    new Request(
      'http://localhost/api/websites/00000000-0000-0000-0000-000000000001/app-reports/overview',
    ),
    { params: Promise.resolve({ websiteId: '00000000-0000-0000-0000-000000000001' }) },
  );
  const body = await response.json();
  const summaryCall = rawQuery.mock.calls.find(
    ([, , name]) => name === 'getAppOverviewSummaryAndDaily',
  );

  expect(response.status).toBe(200);
  expect(String(summaryCall?.[0] ?? '')).toContain("event_name = 'TelemetryDeck.Error.occurred'");
  expect(String(summaryCall?.[0] ?? '')).not.toContain('TelemetryDeck.Error.id');
  expect(summaryCall?.[1]).toMatchObject({
    lastHourStart: new Date('2026-11-20T11:30:00.000Z'),
    now: new Date('2026-11-20T12:00:00.000Z'),
  });
  const retentionCall = rawQuery.mock.calls.find(
    ([, , name]) => name === 'getAppOverviewRetention',
  );
  const retentionSql = String(retentionCall?.[0] ?? '');
  expect(retentionSql).toContain('range_events as');
  expect(retentionSql).toContain('candidate_cohorts as');
  expect(retentionSql).toContain('and not exists (');
  expect(retentionSql).toContain('from session s_prev');
  expect(retentionSql).toContain('e_prev.created_at < bounds.start_day_ts');
  expect(retentionSql).toContain('e.created_at >= {{minimumDate}}');
  expect(retentionSql).toContain('e_prev.created_at >= {{minimumDate}}');
  expect(retentionSql).toContain(
    '(e_prev.created_at at time zone {{timezone}})::date < bounds.start_day',
  );
  expect(retentionSql).toContain("coalesce(e_prev.tag, '') != 'test'");
  expect(retentionSql).toContain('from range_events r');
  expect(retentionSql).not.toContain('first_seen as');
  expect(retentionCall?.[1]).toMatchObject({
    minimumDate: new Date('2026-11-20T11:30:00.000Z'),
  });
  expect(appOverviewResponseSchema.parse(body)).toEqual(body);
  expect(body.identity).toBe('clientUser');
  expect(body.summary).toEqual({
    users: 2,
    usersLastHour: 1,
    events: 8,
    errors: 3,
    mostUsedSdk: 'TelemetryDeckSwift',
  });
  expect(body.dailyUsers).toEqual([{ x: '2026-11-20', y: 2 }]);
});

test('summaryOnly=true skips daily users, retention, and non-sdkName dimensions while keeping schema parity', async () => {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    query: { summaryOnly: 'true' },
    error: undefined,
  } as any);

  const response = await GET(
    new Request(
      'http://localhost/api/websites/00000000-0000-0000-0000-000000000001/app-reports/overview?summaryOnly=true',
    ),
    { params: Promise.resolve({ websiteId: '00000000-0000-0000-0000-000000000001' }) },
  );
  const body = await response.json();
  const queryNames = rawQuery.mock.calls.map(([, , name]) => name);
  const dimensionsCall = rawQuery.mock.calls.find(
    ([, , name]) => name === 'getAppOverviewDimensions',
  );

  const summaryCall = rawQuery.mock.calls.find(([, , name]) => name === 'getAppOverviewSummary');
  expect(response.status).toBe(200);
  expect(queryNames).toEqual(['getAppOverviewSummary', 'getAppOverviewDimensions']);
  expect(String(summaryCall?.[0] ?? '')).toContain("e.event_name = 'TelemetryDeck.Error.occurred'");
  expect(String(summaryCall?.[0] ?? '')).not.toContain('TelemetryDeck.Error.id');
  expect(dimensionsCall?.[0]).toContain("d.data_key = 'TelemetryDeck.SDK.name'");
  expect(dimensionsCall?.[0]).not.toContain('TelemetryDeck.SDK.version');
  expect(appOverviewResponseSchema.parse(body)).toEqual(body);
  expect(body.summary).toEqual({
    users: 2,
    usersLastHour: 1,
    events: 8,
    errors: 3,
    mostUsedSdk: 'TelemetryDeckSwift',
  });
  expect(body.dailyUsers).toEqual([]);
  expect(body.retention).toEqual([]);
  expect(body.dimensions).toEqual({
    sdkName: [{ value: 'TelemetryDeckSwift', users: 2 }],
    sdkVersion: [],
    appVersion: [],
    buildNumber: [],
    systemVersion: [],
  });
});

test('comparison reuses the daily query without loading dimensions or retention', async () => {
  const read = async () =>
    (
      await GET(new Request('http://localhost/'), {
        params: Promise.resolve({ websiteId: '00000000-0000-0000-0000-000000000001' }),
      })
    ).json();
  const full = await read();
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    query: { comparison: 'true' },
  });
  const comparison = await read();
  expect(rawQuery.mock.calls.map(([, , name]) => name)).toEqual([
    'getAppOverviewSummaryAndDaily',
    'getAppOverviewDimensions',
    'getAppOverviewRetention',
    'getAppOverviewSummaryAndDaily',
  ]);
  expect(appOverviewResponseSchema.parse(comparison)).toEqual({
    ...full,
    summary: { ...full.summary, mostUsedSdk: null },
    dimensions: { sdkName: [], sdkVersion: [], appVersion: [], buildNumber: [], systemVersion: [] },
    retention: [],
  });
});

test('does not expose app identity dimensions through a share token', async () => {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { shareToken: { websiteId: '00000000-0000-0000-0000-000000000001' } },
    query: {},
    error: undefined,
  } as any);

  const response = await GET(
    new Request(
      'http://localhost/api/websites/00000000-0000-0000-0000-000000000001/app-reports/overview',
    ),
    { params: Promise.resolve({ websiteId: '00000000-0000-0000-0000-000000000001' }) },
  );

  expect(response.status).toBe(401);
  expect(canViewWebsite).not.toHaveBeenCalled();
  expect(rawQuery).not.toHaveBeenCalled();
});

test('retention applies test-mode predicate to anti-semi-join and omits minimumDate when unset', async () => {
  vi.mocked(getQueryFilters).mockResolvedValue({
    minimumDate: undefined,
    startDate: new Date('2026-11-10T00:00:00.000Z'),
    endDate: new Date('2026-11-20T23:59:59.999Z'),
    timezone: 'UTC',
    tag: 'test',
  } as any);
  rawQuery.mockImplementation(async (_sql, _params, name) => {
    if (name === 'getAppOverviewSummaryAndDaily') {
      return [{ events: 0n, totalUsers: 0n, errors: 0n, usersLastHour: 0n, dailyUsers: [] }];
    }
    if (name === 'getAppOverviewDimensions') {
      return [];
    }
    return [
      { day: 1, eligibleUsers: 0n, returningUsers: 0n, percentage: null },
      { day: 7, eligibleUsers: 0n, returningUsers: 0n, percentage: null },
      { day: 14, eligibleUsers: 0n, returningUsers: 0n, percentage: null },
    ];
  });

  const response = await GET(
    new Request(
      'http://localhost/api/websites/00000000-0000-0000-0000-000000000001/app-reports/overview?testMode=true',
    ),
    { params: Promise.resolve({ websiteId: '00000000-0000-0000-0000-000000000001' }) },
  );
  const body = await response.json();
  const retentionSql = String(
    rawQuery.mock.calls.find(([, , name]) => name === 'getAppOverviewRetention')?.[0] ?? '',
  );

  expect(response.status).toBe(200);
  expect(retentionSql).toContain("e.tag = 'test'");
  expect(retentionSql).toContain("e_prev.tag = 'test'");
  expect(retentionSql).not.toContain('{{minimumDate}}');
  expect(appOverviewResponseSchema.parse(body)).toEqual(body);
  expect(body.retention).toEqual([
    { day: 1, eligibleUsers: 0, returningUsers: 0, percentage: null },
    { day: 7, eligibleUsers: 0, returningUsers: 0, percentage: null },
    { day: 14, eligibleUsers: 0, returningUsers: 0, percentage: null },
  ]);
});

test('overviewQuerySchema validates optional summaryOnly flag', () => {
  expect(overviewQuerySchema.safeParse({ period: '7d' }).success).toBe(true);
  expect(overviewQuerySchema.safeParse({ period: '7d', summaryOnly: 'true' }).success).toBe(true);
  expect(overviewQuerySchema.safeParse({ period: '7d', summaryOnly: 'false' }).success).toBe(true);
  expect(overviewQuerySchema.safeParse({ period: '7d', summaryOnly: 'maybe' }).success).toBe(false);
  expect(overviewQuerySchema.safeParse({ period: '7d', comparison: 'true' }).success).toBe(true);
  expect(overviewQuerySchema.safeParse({ period: '7d', comparison: 'maybe' }).success).toBe(false);
});
