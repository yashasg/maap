import clickhouse from '@/lib/clickhouse';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import type { RevenuParameters } from './getRevenueChart';
import { clickhouseRevenueScope, revenueScope } from './revenueScope';

export interface RevenueStatsResult {
  sum: number;
  count: number;
  average: number;
  unique_count: number;
  arpu: number;
}

export async function getRevenueStats(
  ...args: [websiteId: string, parameters: RevenuParameters, filters: QueryFilters]
) {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
): Promise<RevenueStatsResult> {
  const { sql, queryParams } = revenueScope(websiteId, parameters, filters);

  const total = await prisma
    .rawQuery(
      `
    with ${sql}
    select
      sum(filtered_revenue.revenue) as sum,
      count(case when filtered_revenue.revenue > 0 then 1 end) as count,
      count(distinct filtered_revenue.session_id) as unique_count,
      (select count(${filters.eventPropertyFilters?.length ? 'distinct session_id' : '*'}) from filtered_sessions) as total_sessions
    from filtered_revenue
    `,
      queryParams,
    )
    .then(result => result?.[0]);

  total.average = total.count > 0 ? Number(total.sum) / Number(total.count) : 0;
  total.arpu = total.total_sessions > 0 ? Number(total.sum) / Number(total.total_sessions) : 0;

  return total;
}

async function clickhouseQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
): Promise<RevenueStatsResult> {
  const { sql, queryParams } = clickhouseRevenueScope(websiteId, parameters, filters);

  const total = await clickhouse
    .rawQuery<{
      sum: number;
      count: number;
      unique_count: number;
      total_sessions: number;
    }>(
      `
    with ${sql}
    select
      sum(filtered_revenue.revenue) as sum,
      countIf(filtered_revenue.revenue > 0) as count,
      uniqExact(filtered_revenue.session_id) as unique_count,
      -- Imported-only sessions are not visitors, so they stay out of the ARPU denominator.
      (select ${filters.eventPropertyFilters?.length ? 'uniqExactIf(session_id, tracked_events > 0)' : 'countIf(tracked_events > 0)'} from filtered_sessions) as total_sessions
    from filtered_revenue
    `,
      queryParams,
    )
    .then(result => result?.[0]);

  total.average = total.count > 0 ? total.sum / total.count : 0;
  total.arpu = total.total_sessions > 0 ? total.sum / total.total_sessions : 0;

  return total;
}
