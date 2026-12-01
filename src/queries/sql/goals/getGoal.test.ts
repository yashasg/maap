import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getGoal } from './getGoal';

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
  default: { rawQuery: prismaRawQuery, parseFilters: prismaParseFilters },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: { rawQuery: clickhouseRawQuery, parseFilters: clickhouseParseFilters },
}));

const parseFiltersResult = {
  queryParams: { websiteId: 'website-1' },
  filterQuery: '',
  dateQuery: '',
  joinSessionQuery: '',
  cohortQuery: '',
};

const baseParameters = {
  startDate: new Date('2026-05-18T00:00:00.000Z'),
  endDate: new Date('2026-05-19T00:00:00.000Z'),
  type: 'path',
};

beforeEach(() => {
  prismaRawQuery.mockReset().mockResolvedValue([{ num: 1, total: 2 }]);
  clickhouseRawQuery.mockReset().mockResolvedValue([{ num: 1, total: 2 }]);
  prismaParseFilters.mockReset().mockReturnValue(parseFiltersResult);
  clickhouseParseFilters.mockReset().mockReturnValue(parseFiltersResult);
});

describe.each([
  ['prisma', prismaRawQuery, prismaParseFilters, '{{value}}'],
  ['clickhouse', clickhouseRawQuery, clickhouseParseFilters, '{value:String}'],
] as const)('getGoal %s branch', (mode, rawQuery, parseFilters, param) => {
  beforeEach(() => {
    state.mode = mode;
  });

  test('values without * match exactly', async () => {
    await getGoal('website-1', { ...baseParameters, value: '/my_page' }, {});

    expect(rawQuery.mock.calls[0][0]).toContain(`and url_path = ${param}`);
    expect(parseFilters).toHaveBeenCalledWith(expect.objectContaining({ value: '/my_page' }));
  });

  test('trailing * keeps its existing LIKE pattern', async () => {
    await getGoal('website-1', { ...baseParameters, value: '/blog/*' }, {});

    expect(rawQuery.mock.calls[0][0]).toContain(`and url_path like ${param}`);
    expect(parseFilters).toHaveBeenCalledWith(expect.objectContaining({ value: '/blog/%' }));
  });

  // An inner * used to fall through to `=` and silently match nothing.
  test('inner * matches as a wildcard with literal _', async () => {
    await getGoal('website-1', { ...baseParameters, value: '/blog/*/my_edit' }, {});

    expect(rawQuery.mock.calls[0][0]).toContain(`and url_path like ${param}`);
    expect(parseFilters).toHaveBeenCalledWith(
      expect.objectContaining({ value: '/blog/%/my\\_edit' }),
    );
  });

  test.each([
    ['eq', '=', 'fail'],
    ['neq', '!=', 'fail'],
    ['c', mode === 'prisma' ? 'ilike' : 'like', '%fail%'],
    ['dnc', mode === 'prisma' ? 'not ilike' : 'not like', '%fail%'],
  ] as const)(
    'applies the %s event property filter only to the numerator',
    async (filterOperator, sqlOperator, filterValue) => {
      await getGoal(
        'website-1',
        {
          ...baseParameters,
          type: 'event',
          value: 'checkout',
          filters: [{ property: 'outcome', operator: filterOperator, value: 'fail' }],
        },
        {},
      );

      const [query, params] = rawQuery.mock.calls[0];
      const propertyFilterIndex = query.indexOf('from event_data');

      expect(propertyFilterIndex).toBeGreaterThan(query.indexOf(') as total'));
      expect(query.match(/from event_data/g)).toHaveLength(1);
      expect(query).toContain(
        `string_value${mode === 'prisma' ? ' end' : ')'} ${sqlOperator} ${
          mode === 'prisma' ? '{{goal_filter_0_value}}' : '{goal_filter_0_value:String}'
        }`,
      );
      expect(params).toEqual(
        expect.objectContaining({
          goal_filter_0_key: 'outcome',
          goal_filter_0_value: filterValue,
        }),
      );
    },
  );

  test.each([
    ['path', [{ property: 'outcome', operator: 'eq' as const, value: 'failed' }]],
    ['event', undefined],
  ])('does not add event property SQL for an unfiltered %s goal', async (type, filters) => {
    await getGoal(
      'website-1',
      {
        ...baseParameters,
        type,
        value: type === 'path' ? '/checkout' : 'checkout',
        filters,
      },
      {},
    );

    expect(rawQuery.mock.calls[0][0]).not.toContain('from event_data');
  });
});
