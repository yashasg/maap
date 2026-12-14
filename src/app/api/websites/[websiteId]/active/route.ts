import { z } from 'zod';
import { parseUniversalEventPropertyFilters } from '@/lib/params';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { timezoneParam } from '@/lib/schema';
import { canViewWebsiteSection } from '@/permissions';
import { getActiveVisitors } from '@/queries/sql';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(
    request,
    z.object({ tag: z.string().optional(), timezone: timezoneParam.optional() }),
  );

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewWebsiteSection(auth, websiteId, ['overview', 'realtime']))) {
    return unauthorized();
  }

  const visitors = await getActiveVisitors(websiteId, {
    tag: query?.tag ?? (query?.testMode === 'true' ? 'test' : undefined),
    eventPropertyFilters: parseUniversalEventPropertyFilters(query),
    timezone: query.timezone,
  });

  return json(visitors);
}
