import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getWeeklyTraffic } from './getWeeklyTraffic';

const { state, prismaRawQuery, prismaParseFilters, clickhouseRawQuery, clickhouseParseFilters } =
  vi.hoisted(() => ({
    state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
    prismaRawQuery: vi.fn(),
    prismaParseFilters: vi.fn(),
    clickhouseRawQuery: vi.fn(),
    clickhouseParseFilters: vi.fn(),
  }));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    rawQuery: prismaRawQuery,
    parseFilters: prismaParseFilters,
    getDateWeeklySQL: vi.fn(() => 'weekly_bucket'),
  },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: {
    rawQuery: clickhouseRawQuery,
    parseFilters: clickhouseParseFilters,
  },
}));

const parseFiltersResult = {
  filterQuery: '',
  joinSessionQuery: '',
  cohortQuery: '',
  excludeBounceQuery: '',
  queryParams: {},
};

beforeEach(() => {
  prismaRawQuery.mockReset().mockResolvedValue([]);
  prismaParseFilters.mockReset().mockReturnValue(parseFiltersResult);
  clickhouseRawQuery.mockReset().mockResolvedValue([]);
  clickhouseParseFilters.mockReset().mockReturnValue(parseFiltersResult);
});

describe('getWeeklyTraffic', () => {
  test.each(['prisma', 'clickhouse'] as const)(
    'includes custom events in the %s query',
    async mode => {
      state.mode = mode;

      await getWeeklyTraffic('website-id', {});

      const rawQuery = mode === 'prisma' ? prismaRawQuery : clickhouseRawQuery;
      const [query] = rawQuery.mock.calls[0];

      expect(query).toContain('event_type != 5');
      expect(query).not.toContain('event_type NOT IN (2, 5)');
    },
  );
});
