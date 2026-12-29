import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { isTestMode } from '@/lib/params';
import prisma from '@/lib/prisma';
import type { DateParams, QueryFilters } from '@/lib/types';
import type { RevenuParameters } from './getRevenueChart';
import { isImportedRevenue } from './importedRevenue';

// Ordinary filters qualify sessions. Mode and event properties must match the sale itself.
export function revenueScope(
  websiteId: string,
  parameters: DateParams & { currency: string },
  filters: QueryFilters,
) {
  const { startDate, endDate, currency } = parameters;
  const { queryParams, filterQuery, cohortQuery, joinSessionQuery, dateQuery } =
    prisma.parseFilters({
      ...filters,
      websiteId,
      startDate,
      endDate,
      currency,
    });
  const byEvent = !!filters.eventPropertyFilters?.length;
  const modeQuery = isTestMode(filters)
    ? "and website_event.tag = 'test'"
    : "and coalesce(website_event.tag, '') != 'test'";
  const sql = `
    filtered_sessions as (
      select distinct website_event.website_id, website_event.session_id
        ${byEvent ? ', website_event.event_id' : ''}
      from website_event
      ${cohortQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      ${filterQuery}
    ),
    filtered_revenue as (
      select revenue.website_id, revenue.session_id, revenue.event_name, revenue.created_at, revenue.revenue
      from revenue
      join filtered_sessions
        on filtered_sessions.website_id = revenue.website_id
       and filtered_sessions.session_id = revenue.session_id
       ${
         byEvent
           ? 'and filtered_sessions.event_id = revenue.event_id'
           : `join website_event
                on website_event.event_id = revenue.event_id
               and website_event.website_id = revenue.website_id
               and website_event.session_id = revenue.session_id
               ${modeQuery}`
       }
      where revenue.website_id = {{websiteId::uuid}}
        and revenue.created_at between {{startDate}} and {{endDate}}
        and upper(revenue.currency) = {{currency}}
    )`;
  return { sql, queryParams, modeQuery, filterQuery, cohortQuery, dateQuery };
}

export function clickhouseRevenueScope(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
) {
  const { startDate, endDate, currency } = parameters;
  const { queryParams, filterQuery, cohortQuery, dateQuery } = clickhouse.parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
    currency,
  });
  const byEvent = !!filters.eventPropertyFilters?.length;
  const sql = `
    filtered_sessions as (
      select session_id, ${byEvent ? 'event_id,' : ''}
        countIf(not ${isImportedRevenue('event_name')}) as tracked_events
      from website_event
      ${cohortQuery}
      where website_id = {websiteId:UUID}
        and event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      ${filterQuery}
      group by session_id ${byEvent ? ', event_id' : ''}
    ),
    filtered_revenue as (
      select session_id, event_name, created_at, revenue
      from website_revenue
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and upper(currency) = {currency:String}
        and ${
          byEvent
            ? '(session_id, event_id) in (select session_id, event_id from filtered_sessions)'
            : `(${isImportedRevenue('event_name')} or session_id in (select session_id from filtered_sessions))`
        }
    )`;
  return { sql, queryParams };
}
