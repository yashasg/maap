import clickhouse from '@/lib/clickhouse';
import { DEFAULT_PAGE_SIZE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getEventData';

export async function getEventData(...args: [websiteId: string, filters: QueryFilters]) {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(websiteId: string, filters: QueryFilters) {
  const { rawQuery, parseFilters } = prisma;
  const { page = 1, pageSize } = filters;
  const size = +pageSize || DEFAULT_PAGE_SIZE;
  const offset = +size * (+page - 1);

  const { filterQuery, cohortQuery, joinSessionQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
  });

  const rows = await rawQuery(
    `
    with matching as (
      select website_event.event_id, website_event.event_name, website_event.created_at
      from website_event
      ${cohortQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.created_at between {{startDate}} and {{endDate}}
        ${filterQuery}
        and exists (
          select 1 from event_data d
          where d.website_event_id = website_event.event_id and d.website_id = website_event.website_id
            and d.created_at between {{startDate}} and {{endDate}}
        )
    ), paged_events as (
      select event_id, event_name from matching order by created_at desc
      limit ${size} offset ${offset}
    )
    select
      c.total,
      event_data.website_id as "websiteId",
      event_data.website_event_id as "eventId",
      paged_events.event_name as "eventName",
      event_data.data_key as "dataKey",
      event_data.string_value as "stringValue",
      event_data.number_value as "numberValue",
      event_data.date_value as "dateValue",
      event_data.data_type as "dataType",
      event_data.created_at as "createdAt"
    from (select count(*) as total from matching) c
    left join paged_events on true
    left join event_data on paged_events.event_id = event_data.website_event_id
      and event_data.website_id = {{websiteId::uuid}}
      and event_data.created_at between {{startDate}} and {{endDate}}
    order by event_data.created_at desc
    `,
    queryParams,
    FUNCTION_NAME,
  );

  const count = rows[0].total;
  const data = rows[0].eventId ? rows.map(({ total, ...row }) => row) : [];
  return { data, count, page: +page, pageSize: size };
}

async function clickhouseQuery(websiteId: string, filters: QueryFilters) {
  const { rawQuery, parseFilters } = clickhouse;
  const { page = 1, pageSize } = filters;
  const size = +pageSize || DEFAULT_PAGE_SIZE;
  const offset = +size * (+page - 1);

  const { filterQuery, cohortQuery, queryParams } = parseFilters({ ...filters, websiteId });

  // Selects distinct event IDs matching all filters — reused for count and paged data
  const eventQuery = `
    select event_data.event_id
    from event_data
    any left join (
      select event_id, session_id, website_id, event_name, created_at
      from website_event
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and event_type = 2
    ) website_event
    on website_event.event_id = event_data.event_id
      and website_event.session_id = event_data.session_id
      and website_event.website_id = event_data.website_id
    ${cohortQuery}
    where event_data.website_id = {websiteId:UUID}
      and event_data.created_at between {startDate:DateTime64} and {endDate:DateTime64}
      ${filterQuery}
    group by event_data.event_id
  `;

  const count = await rawQuery(`select count(*) as num from (${eventQuery}) t`, queryParams).then(
    (res: any) => res[0].num,
  );

  const data = await rawQuery(
    `
    with paged_events as (
      ${eventQuery}
      order by max(event_data.created_at) desc
      limit ${size} offset ${offset}
    )
    select
      event_data.website_id as websiteId,
      event_data.event_id as eventId,
      website_event.event_name as eventName,
      data_key as dataKey,
      string_value as stringValue,
      number_value as numberValue,
      date_value as dateValue,
      data_type as dataType,
      event_data.created_at as createdAt
    from event_data
    any left join (
      select event_id, session_id, website_id, event_name
      from website_event
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and event_type = 2
    ) website_event
    on website_event.event_id = event_data.event_id
      and website_event.session_id = event_data.session_id
      and website_event.website_id = event_data.website_id
    inner join paged_events on paged_events.event_id = event_data.event_id
    where event_data.website_id = {websiteId:UUID}
      and event_data.created_at between {startDate:DateTime64} and {endDate:DateTime64}
    order by event_data.created_at desc
    `,
    queryParams,
    FUNCTION_NAME,
  );

  return { data, count, page: +page, pageSize: size };
}
