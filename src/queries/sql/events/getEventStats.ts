import clickhouse from '@/lib/clickhouse';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getEventStats';

export interface EventStatsParameters {
  limit?: number | string;
  groupByProperty?: string;
}

interface WebsiteEventMetric {
  x: string;
  t: string;
  y: number;
}

export async function getEventStats(
  ...args: [websiteId: string, parameters: EventStatsParameters, filters: QueryFilters]
): Promise<WebsiteEventMetric[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: EventStatsParameters,
  filters: QueryFilters,
) {
  const { limit, groupByProperty } = parameters;
  const { timezone = 'utc', unit = 'day' } = filters;
  const { rawQuery, getDateSQL, getDateStringSQL, parseFilters } = prisma;
  const { filterQuery, cohortQuery, joinSessionQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
  });

  if (groupByProperty) {
    const value = `case
      when event_data.data_type = 2 then replace(event_data.string_value, '.0000', '')
      when event_data.data_type = 4 then ${getDateStringSQL(
        'event_data.date_value',
        'second',
        timezone,
      )}
      else event_data.string_value
    end`;
    const filteredEvents = `
      select website_event.event_id, website_event.created_at
      from website_event
      ${cohortQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.created_at between {{startDate}} and {{endDate}}
        and website_event.event_type = 2
        ${filterQuery}
    `;
    const eventDataJoin = `
      join event_data
        on event_data.website_event_id = website_event.event_id
        and event_data.website_id = {{websiteId::uuid}}
        and event_data.created_at between {{startDate}} and {{endDate}}
        and event_data.data_key = {{groupByProperty}}
    `;
    const limitQuery = limit
      ? `where ${value} in (
        select ${value}
        from (${filteredEvents}) website_event
        ${eventDataJoin}
        group by 1
        order by count(*) desc
        limit ${limit}
      )`
      : '';

    return rawQuery(
      `
      select
        ${value} x,
        ${getDateSQL('website_event.created_at', unit, timezone)} t,
        count(*) y
      from (${filteredEvents}) website_event
      ${eventDataJoin}
      ${limitQuery}
      group by x, t
      order by t
      `,
      { ...queryParams, groupByProperty },
      FUNCTION_NAME,
    );
  }

  const limitQuery = limit
    ? `and event_name in (
    select event_name
    from website_event
    ${cohortQuery}
    ${joinSessionQuery}
    where website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type = 2
      ${filterQuery}
    group by event_name
    order by count(*) desc
    limit ${limit}
  )`
    : '';

  return rawQuery(
    `
    select
      event_name x,
      ${getDateSQL('website_event.created_at', unit, timezone)} t,
      count(*) y
    from website_event
    ${cohortQuery}
    ${joinSessionQuery}
    where website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type = 2
      ${filterQuery}
      ${limitQuery}
    group by 1, 2
    order by 2
    `,
    queryParams,
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteId: string,
  parameters: EventStatsParameters,
  filters: QueryFilters,
): Promise<{ x: string; t: string; y: number }[]> {
  const { limit, groupByProperty } = parameters;
  const { timezone = 'UTC', unit = 'day' } = filters;
  const { rawQuery, getDateSQL, getDateStringSQL, parseFilters } = clickhouse;
  const { filterQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
  });

  if (groupByProperty) {
    const value = `multiIf(
      event_data.data_type = 2, replaceAll(event_data.string_value, '.0000', ''),
      event_data.data_type = 4, ${getDateStringSQL('event_data.date_value', 'second', timezone)},
      event_data.string_value
    )`;
    const filteredEvents = `
      select
        website_event.event_id,
        website_event.website_id,
        website_event.session_id,
        website_event.created_at
      from website_event
      ${cohortQuery}
      where website_event.website_id = {websiteId:UUID}
        and website_event.created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and website_event.event_type = 2
        ${filterQuery}
    `;
    const eventDataJoin = `
      inner join event_data
        on event_data.event_id = website_event.event_id
        and event_data.session_id = website_event.session_id
        and event_data.website_id = website_event.website_id
        and event_data.created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and event_data.data_key = {groupByProperty:String}
    `;
    const limitQuery = limit
      ? `where ${value} in (
        select ${value}
        from (${filteredEvents}) website_event
        ${eventDataJoin}
        group by 1
        order by count(*) desc
        limit ${limit}
      )`
      : '';

    return rawQuery(
      `
      select
        ${value} x,
        ${getDateSQL('website_event.created_at', unit, timezone)} t,
        count(*) y
      from (${filteredEvents}) website_event
      ${eventDataJoin}
      ${limitQuery}
      group by x, t
      order by t
      `,
      { ...queryParams, groupByProperty },
      FUNCTION_NAME,
    );
  }

  const limitQuery = limit
    ? `and event_name in (
    select event_name
    from website_event
    ${cohortQuery}
    where website_id = {websiteId:UUID}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
      and event_type = 2
      ${filterQuery}
    group by event_name
    order by count(*) desc
    limit ${limit}
  )`
    : '';

  let sql = '';

  if (filterQuery || cohortQuery) {
    sql = `
    select
      event_name x,
      ${getDateSQL('created_at', unit, timezone)} t,
      count(*) y
    from website_event
    ${cohortQuery}
    where website_id = {websiteId:UUID}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
      and event_type = 2
      ${filterQuery}
      ${limitQuery}
    group by x, t
    order by t
    `;
  } else {
    sql = `
    select
      event_name x,
      ${getDateSQL('created_at', unit, timezone)} t,
      count(*) y
    from (
      select arrayJoin(event_name) as event_name,
        created_at
      from website_event_stats_hourly website_event
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and event_type = 2
        ${limitQuery}
    ) as g
    group by x, t
    order by t
    `;
  }

  return rawQuery(sql, queryParams, FUNCTION_NAME);
}
