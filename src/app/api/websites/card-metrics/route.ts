import { SHARE_CONTEXT_HEADER, SHARE_TOKEN_HEADER } from '@/lib/constants';
import { fetchAccount, getBillingAccess } from '@/lib/load';
import prisma from '@/lib/prisma';
import { getCloudDataDateFloor, parseRequest } from '@/lib/request';
import { json, serverError, unauthorized } from '@/lib/response';
import { canViewTeam } from '@/permissions';
import { cardMetricsInput } from './contract';

const MAX_RANGE_MS = 366 * 24 * 60 * 60 * 1000;
const NATIVE_ERROR_EVENT = 'TelemetryDeck.Error.occurred';

const requestSchema = cardMetricsInput.superRefine((data, context) => {
  if (new Set(data.websiteIds).size !== data.websiteIds.length) {
    context.addIssue({
      code: 'custom',
      path: ['websiteIds'],
      message: 'Website IDs must be unique',
    });
  }
  if (data.startAt > data.endAt) {
    context.addIssue({
      code: 'custom',
      path: ['endAt'],
      message: 'The end date must not be before the start date',
    });
  } else if (data.endAt - data.startAt > MAX_RANGE_MS) {
    context.addIssue({
      code: 'custom',
      path: ['endAt'],
      message: 'The date range must not exceed 366 days',
    });
  }
});

type MetricRow = {
  websiteId: string;
  users: bigint | number;
  errors: bigint | number;
};

function isNativeAppDomain(domain: string | null) {
  if (!domain) return false;
  const value = domain.toLowerCase();
  return (
    ['app.ios', 'app.macos', 'app.android'].includes(value) ||
    value.includes('apps.apple.com/') ||
    value.includes('itunes.apple.com/') ||
    value.includes('play.google.com/')
  );
}

function emptyMetrics(websiteIds: string[]) {
  return {
    data: websiteIds.map(websiteId => ({ websiteId, users: 0, errors: 0 })),
  };
}

export async function POST(request: Request) {
  const { auth, body, error } = await parseRequest(request, requestSchema);
  if (error) return error();

  if (
    !auth.user ||
    auth.shareToken ||
    request.headers.has(SHARE_TOKEN_HEADER) ||
    request.headers.has(SHARE_CONTEXT_HEADER)
  ) {
    return unauthorized();
  }

  const { websiteIds, startAt, endAt, testMode, teamId } = body;

  try {
    let minimumDate: Date | undefined;
    if (teamId) {
      if (!(await canViewTeam(auth, teamId))) {
        return unauthorized();
      }
    } else {
      if (
        !auth.user.isAdmin &&
        (await getBillingAccess({ accountId: auth.user.id }, auth.user.id)).isPastDue
      ) {
        return unauthorized();
      }
      minimumDate = getCloudDataDateFloor(await fetchAccount(auth.user.id));
    }

    const websites = await prisma.client.website.findMany({
      where: {
        id: { in: websiteIds },
        deletedAt: null,
        ...(teamId
          ? { teamId }
          : {
              userId: auth.user.id,
              teamId: null,
            }),
      },
      select: {
        id: true,
        domain: true,
      },
    });

    if (websites.length !== websiteIds.length) {
      return unauthorized();
    }

    const nativeWebsiteIds = websites
      .filter(website => isNativeAppDomain(website.domain))
      .map(website => website.id);
    const requestedStartDate = new Date(startAt);
    const startDate =
      minimumDate && minimumDate > requestedStartDate ? minimumDate : requestedStartDate;
    const endDate = new Date(endAt);
    if (startDate > endDate) {
      return json(emptyMetrics(websiteIds));
    }
    const rows = (await prisma.rawQuery(
      `
      with identity_candidates as (
        select website_id, session_id, distinct_id as user_id
        from session
        where website_id = any({{nativeWebsiteIds}}::uuid[]) and distinct_id <> ''
        union all
        select website_id, session_id, distinct_id as user_id
        from session_link
        where website_id = any({{nativeWebsiteIds}}::uuid[]) and distinct_id <> ''
      ),
      identity_sessions as (
        select website_id, session_id, min(user_id) as user_id
        from identity_candidates
        group by website_id, session_id
        having min(user_id) = max(user_id)
      ),
      event_sessions as (
        select e.website_id, e.session_id,
          count(*) filter (where e.event_name = '${NATIVE_ERROR_EVENT}') as app_errors
        from website_event e
        join website w on w.website_id = e.website_id
        where e.website_id = any({{websiteIds}}::uuid[])
          and e.created_at between {{startDate}} and {{endDate}}
          and e.created_at >= coalesce(w.reset_at, 'epoch'::timestamptz)
          and (
            ({{testMode}} and e.tag = 'test')
            or (not {{testMode}} and coalesce(e.tag, '') != 'test')
          )
          and (e.website_id = any({{nativeWebsiteIds}}::uuid[]) or e.event_type not in (2, 5))
        group by e.website_id, e.session_id
      ),
      event_metrics as (
        select e.website_id,
          case when e.website_id = any({{nativeWebsiteIds}}::uuid[]) then count(distinct identities.user_id)
               else count(*) end as users,
          sum(e.app_errors)::bigint as app_errors
        from event_sessions e
        left join identity_sessions identities using (website_id, session_id)
        group by e.website_id
      ),
      website_errors as (
        select ee.website_id, count(*)::bigint as errors
        from error_event ee
        join website w on w.website_id = ee.website_id
        where ee.website_id = any({{websiteIds}}::uuid[])
          and not (ee.website_id = any({{nativeWebsiteIds}}::uuid[]))
          and ee.created_at between {{startDate}} and {{endDate}}
          and ee.created_at > coalesce(w.reset_at, 'epoch'::timestamptz)
        group by ee.website_id
      )
      select
        w.website_id as "websiteId",
        coalesce(metrics.users, 0)::bigint as users,
        case
          when w.website_id = any({{nativeWebsiteIds}}::uuid[])
            then coalesce(metrics.app_errors, 0)
          else coalesce(website_errors.errors, 0)
        end::bigint as errors
      from website w
      left join event_metrics metrics using (website_id)
      left join website_errors using (website_id)
      where w.website_id = any({{websiteIds}}::uuid[])
      `,
      { websiteIds, nativeWebsiteIds, startDate, endDate, testMode },
      'getWorkspaceCardMetrics',
    )) as MetricRow[];

    const metrics = new Map(
      rows.map(row => [
        row.websiteId,
        {
          websiteId: row.websiteId,
          users: Number(row.users),
          errors: Number(row.errors),
        },
      ]),
    );

    return json({
      data: websiteIds.map(
        websiteId => metrics.get(websiteId) ?? { websiteId, users: 0, errors: 0 },
      ),
    });
  } catch (error) {
    return serverError(error);
  }
}
