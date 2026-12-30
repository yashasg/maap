import clickhouse from '@/lib/clickhouse';
import { DATA_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { EventPropertyFilter, EventPropertySeriesPoint, QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getEventDataPropertySeries';

export async function getEventDataPropertySeries(
  ...args: [
    websiteId: string,
    eventName: string,
    propertyName: string,
    filters: QueryFilters,
    eventFilters?: EventPropertyFilter[],
    errorCategories?: boolean,
  ]
): Promise<EventPropertySeriesPoint[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  eventName: string,
  propertyName: string,
  filters: QueryFilters,
  eventFilters: EventPropertyFilter[] = [],
  errorCategories = false,
): Promise<EventPropertySeriesPoint[]> {
  const { timezone = 'utc', unit = 'day' } = filters;
  const { rawQuery, getDateSQL, parseFilters, getPropertyFilterQuery } = prisma;
  const { filterQuery, cohortQuery, joinSessionQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    timezone,
  });
  const { sql: pfSQL, params: pfParams } = getPropertyFilterQuery(eventFilters, 'event', timezone);
  const categories = errorCategories
    ? `cross join lateral (
         select 'overall' as category
         union
         select c.string_value from event_data c
         where c.website_id = event_data.website_id and c.website_event_id = event_data.website_event_id
           and c.created_at between {{startDate}} and {{endDate}}
           and c.data_key = 'TelemetryDeck.Error.category' and c.data_type = 1
           and c.string_value in ('thrown-exception', 'user-input', 'app-state')
       ) categories`
    : '';

  return rawQuery(
    `
    select
      event_data.string_value as x,
      ${getDateSQL('event_data.created_at', unit, timezone)} t,
      ${errorCategories ? 'categories.category,' : ''}
      count(*) y
    from event_data
    join website_event on website_event.event_id = event_data.website_event_id
      and website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type = 2
      and website_event.event_name = {{eventName}}
    ${categories}
    ${cohortQuery}
    ${joinSessionQuery}
    where event_data.website_id = {{websiteId::uuid}}
      and event_data.created_at between {{startDate}} and {{endDate}}
      and event_data.data_key = {{propertyName}}
      and event_data.data_type in (${DATA_TYPE.string}, ${DATA_TYPE.boolean})
      ${filterQuery}
      ${pfSQL}
    group by 1, 2 ${errorCategories ? ', 3' : ''}
    order by 2
    `,
    { ...queryParams, eventName, propertyName, ...pfParams },
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteId: string,
  eventName: string,
  propertyName: string,
  filters: QueryFilters,
  eventFilters: EventPropertyFilter[] = [],
  errorCategories = false,
): Promise<EventPropertySeriesPoint[]> {
  const { timezone = 'UTC', unit = 'day' } = filters;
  const { rawQuery, getDateSQL, parseFilters, getPropertyFilterQuery } = clickhouse;
  const { filterQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    timezone,
  });
  const { sql: pfSQL, params: pfParams } = getPropertyFilterQuery(eventFilters, 'event', timezone);
  const categories = errorCategories
    ? `any left join (
         select event_id, groupUniqArray(string_value) as names from event_data
         where website_id = {websiteId:UUID}
           and created_at between {startDate:DateTime64} and {endDate:DateTime64}
           and data_key = 'TelemetryDeck.Error.category' and data_type = 1
           and string_value in ('thrown-exception', 'user-input', 'app-state')
         group by event_id
       ) categories on categories.event_id = event_data.event_id`
    : '';

  return rawQuery(
    `
    select
      event_data.string_value as x,
      ${getDateSQL('event_data.created_at', unit, timezone)} as t,
      ${errorCategories ? "arrayJoin(arrayConcat(['overall'], categories.names)) as category," : ''}
      count() as y
    from event_data
    any left join (
          select *
          from website_event
          where website_id = {websiteId:UUID}
            and created_at between {startDate:DateTime64} and {endDate:DateTime64}
            and event_type = 2
            and event_name = {eventName:String}) website_event
    on website_event.event_id = event_data.event_id
      and website_event.session_id = event_data.session_id
      and website_event.website_id = event_data.website_id
    ${categories}
    ${cohortQuery}
    where event_data.website_id = {websiteId:UUID}
      and event_data.created_at between {startDate:DateTime64} and {endDate:DateTime64}
      and event_data.event_name = {eventName:String}
      and event_data.data_key = {propertyName:String}
      and event_data.data_type in (${DATA_TYPE.string}, ${DATA_TYPE.boolean})
    ${filterQuery}
    ${pfSQL}
    group by x, t ${errorCategories ? ', category' : ''}
    order by t
    `,
    { ...queryParams, eventName, propertyName, ...pfParams },
    FUNCTION_NAME,
  );
}
