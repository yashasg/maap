import { z } from 'zod';
import { parseEventPropertyFilters } from '@/lib/params';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { filterParams, timezoneParam, unitParam, withPeriodDateRange } from '@/lib/schema';
import { canViewWebsiteSection } from '@/permissions';
import { getEventDataPropertySeries } from '@/queries/sql/events/getEventDataPropertySeries';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = withPeriodDateRange({
    startAt: z.coerce.number().int(),
    endAt: z.coerce.number().int(),
    eventName: z.string(),
    propertyName: z.string(),
    errorCategories: z.enum(['true', 'false']).optional(),
    timezone: timezoneParam.optional(),
    unit: unitParam.optional(),
    ...filterParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewWebsiteSection(auth, websiteId, 'events'))) {
    return unauthorized();
  }

  const { eventName, propertyName, errorCategories, ...rest } = query;
  if (
    errorCategories === 'true' &&
    (eventName !== 'TelemetryDeck.Error.occurred' || propertyName !== 'TelemetryDeck.Error.id')
  ) {
    return badRequest();
  }
  const filters = await getQueryFilters(rest, websiteId);
  const eventFilters = parseEventPropertyFilters(query);
  const data = await getEventDataPropertySeries(
    websiteId,
    eventName,
    propertyName,
    filters,
    eventFilters,
    errorCategories === 'true',
  );

  return json(data);
}
