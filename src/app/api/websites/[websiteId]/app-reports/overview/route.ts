import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, serverError, unauthorized } from '@/lib/response';
import { canViewWebsite } from '@/permissions';
import { getReportEventFilter } from '@/queries/sql/getReportEventFilter';
import { overviewQuerySchema } from './contract';

const PROPERTY_DIMENSIONS = [
  ['TelemetryDeck.SDK.name', 'sdkName'],
  ['TelemetryDeck.SDK.version', 'sdkVersion'],
  ['TelemetryDeck.AppInfo.version', 'appVersion'],
  ['TelemetryDeck.AppInfo.buildNumber', 'buildNumber'],
  ['TelemetryDeck.Device.systemVersion', 'systemVersion'],
] as const;

type DailyRow = { x: string; y: bigint | number };
type SummaryRow = {
  events: bigint | number;
  totalUsers: bigint | number;
  errors: bigint | number;
  usersLastHour: bigint | number;
  dailyUsers?: DailyRow[] | string;
};
type DimensionRow = { dimension: string; value: string; users: bigint | number };
type RetentionRow = {
  day: number;
  eligibleUsers: bigint | number;
  returningUsers: bigint | number;
  percentage: number | string | null;
};

function number(value: bigint | number | string | null | undefined) {
  return value == null ? 0 : Number(value);
}

function modePredicate(isTest: boolean, alias = 'e') {
  return isTest ? `${alias}.tag = 'test'` : `coalesce(${alias}.tag, '') != 'test'`;
}

function dimensionsSql(eventMode: string, summaryOnly: boolean) {
  if (summaryOnly) {
    return `
      with scoped as (
        select e.event_id, e.created_at, s.distinct_id
        from website_event e
        join session s
          on s.website_id = e.website_id and s.session_id = e.session_id
        where e.website_id = {{websiteId::uuid}}
          and e.created_at between {{startDate}} and {{endDate}}
          and nullif(s.distinct_id, '') is not null
          and ${eventMode}
      ),
      identities as (
        select distinct distinct_id from scoped
      ),
      latest as (
        select distinct on (scoped.distinct_id)
          scoped.distinct_id,
          d.string_value
        from scoped
        join event_data d
          on d.website_id = {{websiteId::uuid}}
         and d.website_event_id = scoped.event_id
         and d.data_key = 'TelemetryDeck.SDK.name'
        order by scoped.distinct_id, scoped.created_at desc, scoped.event_id desc
      )
      select
        'sdkName'::text as dimension,
        coalesce(nullif(latest.string_value, ''), 'Unknown') as value,
        count(*) as users
      from identities
      left join latest
        on latest.distinct_id = identities.distinct_id
      group by coalesce(nullif(latest.string_value, ''), 'Unknown')
      order by users desc, value
    `;
  }

  return `
    with scoped as (
      select e.event_id, e.created_at, s.distinct_id
      from website_event e
      join session s
        on s.website_id = e.website_id and s.session_id = e.session_id
      where e.website_id = {{websiteId::uuid}}
        and e.created_at between {{startDate}} and {{endDate}}
        and nullif(s.distinct_id, '') is not null
        and ${eventMode}
    ),
    identities as (
      select distinct distinct_id from scoped
    ),
    keys(data_key, dimension) as (
      values
        ('TelemetryDeck.SDK.name', 'sdkName'),
        ('TelemetryDeck.SDK.version', 'sdkVersion'),
        ('TelemetryDeck.AppInfo.version', 'appVersion'),
        ('TelemetryDeck.AppInfo.buildNumber', 'buildNumber'),
        ('TelemetryDeck.Device.systemVersion', 'systemVersion')
    ),
    latest as (
      select distinct on (scoped.distinct_id, keys.dimension)
        scoped.distinct_id,
        keys.dimension,
        d.string_value
      from scoped
      join event_data d
        on d.website_id = {{websiteId::uuid}}
       and d.website_event_id = scoped.event_id
       and d.data_key in (
         'TelemetryDeck.SDK.name',
         'TelemetryDeck.SDK.version',
         'TelemetryDeck.AppInfo.version',
         'TelemetryDeck.AppInfo.buildNumber',
         'TelemetryDeck.Device.systemVersion'
       )
      join keys on keys.data_key = d.data_key
      order by scoped.distinct_id, keys.dimension, scoped.created_at desc, scoped.event_id desc
    )
    select
      keys.dimension,
      coalesce(nullif(latest.string_value, ''), 'Unknown') as value,
      count(*) as users
    from identities
    cross join keys
    left join latest
      on latest.distinct_id = identities.distinct_id
     and latest.dimension = keys.dimension
    group by keys.dimension, coalesce(nullif(latest.string_value, ''), 'Unknown')
    order by keys.dimension, users desc, value
  `;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, overviewQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!auth.user || !(await canViewWebsite({ user: auth.user }, websiteId))) return unauthorized();

  try {
    const filters = await getQueryFilters(query, websiteId);
    const { startDate, endDate, minimumDate, timezone = 'UTC' } = filters;
    const isTest = filters.tag === 'test' || filters.tag === 'eq.test';
    const summaryOnly = query.summaryOnly === 'true';
    const comparison = query.comparison === 'true';
    const now = new Date();
    const rollingHourStart = new Date(now.getTime() - 60 * 60 * 1000);
    const lastHourStart =
      minimumDate && minimumDate > rollingHourStart ? minimumDate : rollingHourStart;
    const properties = getReportEventFilter(filters);
    const eventMode = `${modePredicate(isTest)} ${properties.sql}`;
    const prevEventMode = `${modePredicate(isTest, 'e_prev')} ${getReportEventFilter(filters, 'e_prev').sql}`;
    const queryParams = { ...properties.params, websiteId, startDate, endDate, timezone };
    const historyFloorPredicate = minimumDate ? 'and e.created_at >= {{minimumDate}}' : '';
    const prevHistoryFloorPredicate = minimumDate ? 'and e_prev.created_at >= {{minimumDate}}' : '';

    const [summaryRows, dimensionRows, retentionRows] = summaryOnly
      ? [
          ...(await Promise.all([
            prisma.rawQuery(
              `
              with last_hour as (
                select count(distinct nullif(s.distinct_id, '')) as users
                from website_event e
                join session s
                  on s.website_id = e.website_id and s.session_id = e.session_id
                where e.website_id = {{websiteId::uuid}}
                  and e.created_at >= {{lastHourStart}}
                  and e.created_at <= {{now}}
                  and ${eventMode}
              )
              select
                count(*) as events,
                count(distinct nullif(s.distinct_id, '')) as "totalUsers",
                count(*) filter (where e.event_name = 'TelemetryDeck.Error.occurred') as errors,
                (select users from last_hour) as "usersLastHour"
              from website_event e
              join session s
                on s.website_id = e.website_id and s.session_id = e.session_id
              where e.website_id = {{websiteId::uuid}}
                and e.created_at between {{startDate}} and {{endDate}}
                and ${eventMode}
              `,
              { ...queryParams, lastHourStart, now },
              'getAppOverviewSummary',
            ) as Promise<SummaryRow[]>,
            prisma.rawQuery(
              dimensionsSql(eventMode, true),
              queryParams,
              'getAppOverviewDimensions',
            ) as Promise<DimensionRow[]>,
          ])),
          [] as RetentionRow[],
        ]
      : await Promise.all([
          prisma.rawQuery(
            `
            with scoped as (
              select
                (e.created_at at time zone {{timezone}})::date as day,
                nullif(s.distinct_id, '') as distinct_id,
                e.event_name
              from website_event e
              join session s
                on s.website_id = e.website_id and s.session_id = e.session_id
              where e.website_id = {{websiteId::uuid}}
                and e.created_at between {{startDate}} and {{endDate}}
                and ${eventMode}
            ),
            bounds as (
              select
                ({{startDate}}::timestamptz at time zone {{timezone}})::date as start_day,
                ({{endDate}}::timestamptz at time zone {{timezone}})::date as end_day
            ),
            days as (
              select generate_series(start_day, end_day, interval '1 day')::date as day
              from bounds
            ),
            counts as (
              select day, count(distinct distinct_id) as users
              from scoped
              group by day
            ),
            last_hour as (
              select count(distinct nullif(s.distinct_id, '')) as users
              from website_event e
              join session s
                on s.website_id = e.website_id and s.session_id = e.session_id
              where e.website_id = {{websiteId::uuid}}
                and e.created_at >= {{lastHourStart}}
                and e.created_at <= {{now}}
                and ${eventMode}
            )
            select
              (select count(*) from scoped) as events,
              (select count(distinct distinct_id) from scoped) as "totalUsers",
              (select count(*) filter (where event_name = 'TelemetryDeck.Error.occurred') from scoped) as errors,
              (select users from last_hour) as "usersLastHour",
              coalesce(
                (
                  select json_agg(
                    json_build_object('x', to_char(days.day, 'YYYY-MM-DD'), 'y', coalesce(counts.users, 0))
                    order by days.day
                  )
                  from days
                  left join counts using (day)
                ),
                '[]'::json
              ) as "dailyUsers"
            `,
            { ...queryParams, lastHourStart, now },
            'getAppOverviewSummaryAndDaily',
          ) as Promise<SummaryRow[]>,
          comparison
            ? []
            : (prisma.rawQuery(
                dimensionsSql(eventMode, false),
                queryParams,
                'getAppOverviewDimensions',
              ) as Promise<DimensionRow[]>),
          comparison
            ? []
            : (prisma.rawQuery(
                `
            with bounds as (
              select
                ({{startDate}}::timestamptz at time zone {{timezone}})::date as start_day,
                ({{endDate}}::timestamptz at time zone {{timezone}})::date as end_day,
                ((({{startDate}}::timestamptz at time zone {{timezone}})::date)::timestamp at time zone {{timezone}}) as start_day_ts
            ),
            range_events as (
              select
                s.distinct_id,
                e.created_at,
                (e.created_at at time zone {{timezone}})::date as activity_day
              from bounds
              join website_event e
                on e.website_id = {{websiteId::uuid}}
               and e.created_at >= least({{startDate}}::timestamptz, bounds.start_day_ts)
               ${historyFloorPredicate}
               and e.created_at <= {{endDate}}
               and ${eventMode}
              join session s
                on s.website_id = e.website_id and s.session_id = e.session_id
              where nullif(s.distinct_id, '') is not null
            ),
            candidate_cohorts as (
              select
                r.distinct_id,
                min(r.activity_day) as cohort_day
              from range_events r
              group by r.distinct_id
            ),
            cohort as (
              select c.distinct_id, c.cohort_day
              from candidate_cohorts c
              cross join bounds
              where c.cohort_day between bounds.start_day and bounds.end_day
                and not exists (
                  select 1
                  from session s_prev
                  join website_event e_prev
                    on e_prev.website_id = s_prev.website_id
                   and e_prev.session_id = s_prev.session_id
                  where s_prev.website_id = {{websiteId::uuid}}
                    and s_prev.distinct_id = c.distinct_id
                    and e_prev.created_at < bounds.start_day_ts
                    ${prevHistoryFloorPredicate}
                    and (e_prev.created_at at time zone {{timezone}})::date < bounds.start_day
                    and ${prevEventMode}
                )
            ),
            activity as (
              select distinct
                r.distinct_id,
                r.activity_day
              from range_events r
              join cohort c
                on c.distinct_id = r.distinct_id
              where r.created_at >= {{startDate}}
                and r.created_at <= {{endDate}}
            ),
            intervals(day) as (values (1), (7), (14)),
            counts as (
              select
                intervals.day,
                count(cohort.distinct_id) filter (
                  where cohort.cohort_day + intervals.day <= bounds.end_day
                ) as "eligibleUsers",
                count(activity.distinct_id) filter (
                  where cohort.cohort_day + intervals.day <= bounds.end_day
                ) as "returningUsers"
              from intervals
              cross join bounds
              left join cohort on true
              left join activity
                on activity.distinct_id = cohort.distinct_id
               and activity.activity_day = cohort.cohort_day + intervals.day
              group by intervals.day
            )
            select
              day,
              "eligibleUsers",
              "returningUsers",
              case
                when "eligibleUsers" = 0 then null
                else round(100.0 * "returningUsers" / "eligibleUsers", 1)
              end as percentage
            from counts
            order by day
            `,
                { ...queryParams, minimumDate },
                'getAppOverviewRetention',
              ) as Promise<RetentionRow[]>),
        ]);

    const summary = summaryRows[0] ?? { events: 0, totalUsers: 0, errors: 0, usersLastHour: 0 };
    const rawDaily = summaryOnly ? [] : (summary.dailyUsers ?? []);
    const dailyRows: DailyRow[] = typeof rawDaily === 'string' ? JSON.parse(rawDaily) : rawDaily;
    const dimensions = Object.fromEntries(
      PROPERTY_DIMENSIONS.map(([, dimension]) => [
        dimension,
        dimensionRows
          .filter(row => row.dimension === dimension)
          .map(row => ({ value: row.value, users: number(row.users) })),
      ]),
    );

    return json({
      identity: 'clientUser',
      range: {
        startAt: startDate.toISOString(),
        endAt: endDate.toISOString(),
        timezone,
      },
      summary: {
        users: number(summary.totalUsers),
        usersLastHour: number(summary.usersLastHour),
        events: number(summary.events),
        errors: number(summary.errors),
        mostUsedSdk: dimensions.sdkName?.[0]?.value ?? null,
      },
      dailyUsers: dailyRows.map(row => ({ x: row.x, y: number(row.y) })),
      retention: retentionRows.map(row => ({
        day: row.day,
        eligibleUsers: number(row.eligibleUsers),
        returningUsers: number(row.returningUsers),
        percentage: row.percentage == null ? null : number(row.percentage),
      })),
      dimensions,
    });
  } catch (error) {
    return serverError(error);
  }
}
