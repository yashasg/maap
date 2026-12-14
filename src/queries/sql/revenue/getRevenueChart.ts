import clickhouse from '@/lib/clickhouse';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import { clickhouseRevenueScope, revenueScope } from './revenueScope';

export interface RevenuParameters {
  startDate: Date;
  endDate: Date;
  unit: string;
  timezone: string;
  currency: string;
  compare?: string;
}

export interface RevenueChartResult {
  chart: {
    x: string;
    t: string;
    y: number;
    count: number;
  }[];
}

export async function getRevenueChart(
  ...args: [websiteId: string, parameters: RevenuParameters, filters: QueryFilters]
): Promise<RevenueChartResult> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
) {
  const { unit = 'day', timezone = 'utc' } = parameters;
  const { getDateSQL, rawQuery } = prisma;
  const { sql, queryParams } = revenueScope(websiteId, parameters, filters);

  const chart = await rawQuery(
    `
    with ${sql}
    select
      filtered_revenue.event_name x,
      ${getDateSQL('filtered_revenue.created_at', unit, timezone)} t,
      sum(filtered_revenue.revenue) y,
      count(case when filtered_revenue.revenue > 0 then 1 end) count
    from filtered_revenue
    group by x, t
    order by t
    `,
    queryParams,
  );

  return { chart };
}

async function clickhouseQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
) {
  const { unit = 'day', timezone = 'utc' } = parameters;
  const { getDateSQL, rawQuery } = clickhouse;
  const { sql, queryParams } = clickhouseRevenueScope(websiteId, parameters, filters);

  const chart = await rawQuery<{ x: string; t: string; y: number; count: number }[]>(
    `
    with ${sql}
    select
      filtered_revenue.event_name x,
      ${getDateSQL('filtered_revenue.created_at', unit, timezone)} t,
      sum(filtered_revenue.revenue) y,
      countIf(filtered_revenue.revenue > 0) count
    from filtered_revenue
    group by x, t
    order by t
    `,
    queryParams,
  );

  return { chart };
}
