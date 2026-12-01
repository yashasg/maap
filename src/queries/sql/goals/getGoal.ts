import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import { getWildcardMatch } from '@/lib/search';
import type { EventFilterSpec, QueryFilters } from '@/lib/types';

export interface GoalParameters {
  startDate: Date;
  endDate: Date;
  type: string;
  value: string;
  filters?: EventFilterSpec[];
}

export interface GoalResult {
  num: number;
  total: number;
}

function mapGoalFilters(goalFilters: EventFilterSpec[] | undefined, likeOp: string) {
  const params: Record<string, string> = {};
  const mapped = (goalFilters ?? []).map((filter, index) => {
    const keyParam = `goal_filter_${index}_key`;
    const valueParam = `goal_filter_${index}_value`;
    const isLike = filter.operator === 'c' || filter.operator === 'dnc';
    const op =
      filter.operator === 'neq'
        ? '!='
        : filter.operator === 'c'
          ? likeOp
          : filter.operator === 'dnc'
            ? `not ${likeOp}`
            : '=';
    params[keyParam] = filter.property;
    params[valueParam] = isLike ? `%${filter.value}%` : filter.value;
    return { index, keyParam, valueParam, op };
  });
  return { mapped, params };
}

export async function getGoal(
  ...args: [websiteId: string, params: GoalParameters, filters: QueryFilters]
): Promise<GoalResult> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: GoalParameters,
  filters: QueryFilters,
) {
  const { startDate, endDate, type, value, filters: goalFilters } = parameters;
  const { rawQuery, parseFilters } = prisma;
  const eventType = type === 'path' ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent;
  const column = type === 'path' ? 'url_path' : 'event_name';

  const { operator, value: paramValue } = getWildcardMatch(value);

  const { filterQuery, dateQuery, joinSessionQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    value: paramValue,
    startDate,
    endDate,
    eventType,
  });

  const excludeEventTypeFilterQuery = filterQuery
    .split('\n')
    .filter(filter => !filter.includes('event_type'))
    .join('\n')
    .trim();
  const { mapped, params: goalFilterParams } = mapGoalFilters(
    type === 'event' ? goalFilters : undefined,
    'ilike',
  );
  const goalFilterQuery = mapped
    .map(
      ({ index, keyParam, valueParam, op }) => `and exists (
        select 1 from event_data goal_event_data_${index}
        where goal_event_data_${index}.website_event_id = website_event.event_id
          and goal_event_data_${index}.website_id = {{websiteId::uuid}}
          and goal_event_data_${index}.created_at between {{startDate}} and {{endDate}}
          and goal_event_data_${index}.data_key = {{${keyParam}}}
          and case when goal_event_data_${index}.data_type = 2 then replace(goal_event_data_${index}.string_value, '.0000', '') else goal_event_data_${index}.string_value end ${op} {{${valueParam}}}
      )`,
    )
    .join('\n');

  return rawQuery(
    `
    select count(distinct website_event.session_id) as num,
    (
      select count(distinct website_event.session_id)
      from website_event
      ${cohortQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId::uuid}}
      ${dateQuery}
      ${excludeEventTypeFilterQuery}
    ) as total
    from website_event
    ${cohortQuery}
    ${joinSessionQuery}
    where website_event.website_id = {{websiteId::uuid}}
      and ${column} ${operator} {{value}}
      ${dateQuery}
      ${filterQuery}
      ${goalFilterQuery}
    `,
    { ...queryParams, ...goalFilterParams },
  ).then(results => results?.[0]);
}

async function clickhouseQuery(
  websiteId: string,
  parameters: GoalParameters,
  filters: QueryFilters,
) {
  const { startDate, endDate, type, value, filters: goalFilters } = parameters;
  const { rawQuery, parseFilters } = clickhouse;
  const eventType = type === 'path' ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent;
  const column = type === 'path' ? 'url_path' : 'event_name';

  const { operator, value: paramValue } = getWildcardMatch(value);

  const { filterQuery, dateQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    value: paramValue,
    startDate,
    endDate,
    eventType,
  });

  const excludeEventTypeFilterQuery = filterQuery
    .split('\n')
    .filter(filter => !filter.includes('event_type'))
    .join('\n')
    .trim();
  const { mapped, params: goalFilterParams } = mapGoalFilters(
    type === 'event' ? goalFilters : undefined,
    'like',
  );
  const goalFilterQuery = mapped
    .map(
      ({ keyParam, valueParam, op }) => `and website_event.event_id in (
        select event_id from event_data
        where website_id = {websiteId:UUID}
          and created_at between {startDate:DateTime64} and {endDate:DateTime64}
          and data_key = {${keyParam}:String}
          and multiIf(data_type = 2, replaceAll(string_value, '.0000', ''), string_value) ${op} {${valueParam}:String}
      )`,
    )
    .join('\n');

  return rawQuery(
    `
    select count(distinct session_id) as num,
    (
      select count(distinct session_id)
      from website_event
      ${cohortQuery}
      where website_id = {websiteId:UUID}
        ${dateQuery}
        ${excludeEventTypeFilterQuery}
    ) as total
    from website_event
    ${cohortQuery}
    where website_id = {websiteId:UUID}
      and ${column} ${operator} {value:String}
      ${dateQuery}
      ${filterQuery}
      ${goalFilterQuery}
    `,
    { ...queryParams, ...goalFilterParams },
  ).then(results => results?.[0]);
}
