import { subMinutes } from 'date-fns';
import clickhouse from '@/lib/clickhouse';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { ActiveVisitors, QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getActiveVisitors';

export async function getActiveVisitors(
  ...args: [websiteId: string, filters?: QueryFilters]
): Promise<ActiveVisitors | null> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

function activeFilters(websiteId: string, filters: QueryFilters = {}) {
  const endDate = new Date();
  return {
    websiteId,
    startDate: subMinutes(endDate, 5),
    endDate,
    tag: filters.tag === 'test' || filters.tag === 'eq.test' ? 'test' : 'neq.test',
    eventPropertyFilters: filters.eventPropertyFilters,
    timezone: filters.timezone,
  };
}

async function relationalQuery(websiteId: string, filters?: QueryFilters) {
  const { rawQuery, parseFilters } = prisma;
  const { queryParams, filterQuery } = parseFilters(activeFilters(websiteId, filters));

  const result = await rawQuery(
    `
    select count(distinct session_id) as "visitors"
    from website_event
    where website_id = {{websiteId::uuid}}
    and created_at >= {{startDate}}
    ${filterQuery}
    `,
    queryParams,
    FUNCTION_NAME,
  );

  return result?.[0] ?? null;
}

async function clickhouseQuery(
  websiteId: string,
  filters?: QueryFilters,
): Promise<ActiveVisitors | null> {
  const { rawQuery, parseFilters } = clickhouse;
  const { queryParams, filterQuery } = parseFilters(activeFilters(websiteId, filters));

  const result = await rawQuery(
    `
    select
      count(distinct session_id) as "visitors"
    from website_event
    where website_id = {websiteId:UUID}
      and created_at >= {startDate:DateTime64}
      ${filterQuery}
    `,
    queryParams,
    FUNCTION_NAME,
  );

  return result[0] ?? null;
}
