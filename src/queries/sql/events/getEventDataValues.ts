import clickhouse from '@/lib/clickhouse';
import { DATA_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getEventDataValues';

interface WebsiteEventData {
  propertyName?: string;
  value: string | null;
  total: number;
}

type ValueFilters = QueryFilters & { propertyName: string | string[]; dataType?: number };

export async function getEventDataValues(
  ...args: [websiteId: string, eventName: string | undefined, filters: ValueFilters]
): Promise<WebsiteEventData[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  eventName: string | undefined,
  filters: ValueFilters,
) {
  const { rawQuery, parseFilters, getDateSQL } = prisma;
  const { dataType, propertyName } = filters;
  const batch = Array.isArray(propertyName);
  const array = dataType === DATA_TYPE.array;
  const { filterQuery, joinSessionQuery, cohortQuery, excludeBounceQuery, queryParams } =
    parseFilters({
      ...filters,
      websiteId,
    });
  const eventNameFilter = eventName ? 'and website_event.event_name = {{eventName}}' : '';

  const value = array
    ? 'array_item.value'
    : `case
         when data_type = 2 then replace(string_value, '.0000', '')
         when data_type = 4 then ${getDateSQL('date_value', 'hour')}
         else string_value
       end`;
  const counts = `
    select
      ${batch ? 'event_data.data_key as "propertyName",' : ''}
      ${value} as "value",
      count(*) as "total"
    from ${array ? 'event_data' : 'event_filter_data'} event_data
    join website_event on website_event.event_id = event_data.website_event_id
      and website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and (website_event.event_type = 2 ${array ? '' : "or event_data.data_key = 'platform'"})
      ${eventNameFilter}
    ${array ? "cross join lateral jsonb_array_elements_text(coalesce(event_data.string_value, '[]')::jsonb) as array_item(value)" : ''}
    ${cohortQuery}
    ${joinSessionQuery}
    ${excludeBounceQuery}
    where event_data.website_id = {{websiteId::uuid}}
      and event_data.created_at between {{startDate}} and {{endDate}}
      and event_data.data_key = ${batch ? 'any({{propertyName}}::text[])' : '{{propertyName}}'}
      ${dataType ? 'and event_data.data_type = {{dataType}}' : ''}
    ${filterQuery}
    group by ${batch ? 'event_data.data_key,' : ''} value`;
  return rawQuery(
    batch
      ? `with counts as (${counts}), ranked as (
           select *, row_number() over (partition by "propertyName" order by total desc, value) as rank
           from counts
         )
         select "propertyName", value, total from ranked where rank <= 100 order by "propertyName", rank`
      : `${counts} order by total desc, value limit 100`,
    { ...queryParams, eventName },
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteId: string,
  eventName: string | undefined,
  filters: ValueFilters,
): Promise<WebsiteEventData[]> {
  const { rawQuery, parseFilters } = clickhouse;
  const { dataType } = filters;
  const batch = Array.isArray(filters.propertyName);
  const { filterQuery, cohortQuery, excludeBounceQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
  });
  const eventNameFilter = eventName ? 'and event_name = {eventName:String}' : '';
  const eventDataNameFilter = eventName ? 'and event_data.event_name = {eventName:String}' : '';

  const value =
    dataType === DATA_TYPE.array
      ? "arrayJoin(JSONExtract(ifNull(event_data.string_value, '[]'), 'Array(String)'))"
      : `multiIf(data_type = 2, replaceAll(string_value, '.0000', ''),
               data_type = 4, toString(date_trunc('hour', date_value)),
               string_value)`;

  return rawQuery(
    `
    select
      ${batch ? 'event_data.data_key as propertyName,' : ''}
      ${value} as "value",
      count(*) as "total"
    from event_data
    any left join (
          select *
          from website_event
          where website_id = {websiteId:UUID}
            and created_at between {startDate:DateTime64} and {endDate:DateTime64}
            and event_type = 2
            ${eventNameFilter}) website_event
    on website_event.event_id = event_data.event_id
      and website_event.session_id = event_data.session_id
      and website_event.website_id = event_data.website_id
    ${cohortQuery}
    ${excludeBounceQuery}
    where event_data.website_id = {websiteId:UUID}
      and event_data.created_at between {startDate:DateTime64} and {endDate:DateTime64}
      ${eventDataNameFilter}
      and event_data.data_key ${batch ? 'in {propertyName:Array(String)}' : '= {propertyName:String}'}
      ${dataType ? `and event_data.data_type = ${dataType}` : ''}
    ${filterQuery}
    group by ${batch ? 'propertyName,' : ''} value
    order by ${batch ? 'propertyName,' : ''} total desc, value
    limit 100 ${batch ? 'by propertyName' : ''}
    `,
    { ...queryParams, eventName },
    FUNCTION_NAME,
  );
}
