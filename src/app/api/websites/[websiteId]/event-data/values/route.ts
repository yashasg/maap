import { z } from 'zod';
import { FIELD_LENGTH, MAX_EVENT_VALUE_PROPERTIES } from '@/lib/constants';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { filterParams, timezoneParam, withPeriodDateRange } from '@/lib/schema';
import { canViewWebsiteSection } from '@/permissions';
import { getEventDataValues } from '@/queries/sql';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = withPeriodDateRange({
    startAt: z.coerce.number().int(),
    endAt: z.coerce.number().int(),
    timezone: timezoneParam.optional(),
    eventName: z.string().optional(),
    propertyName: z.string(),
    additionalPropertyNames: z.string().optional(),
    dataType: z.coerce.number().int().optional(),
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

  const { eventName, propertyName, additionalPropertyNames, dataType } = query;
  let names: string[] | undefined;
  if (additionalPropertyNames !== undefined) {
    let extra: unknown;
    try {
      extra = JSON.parse(additionalPropertyNames);
    } catch {
      return badRequest();
    }
    if (!Array.isArray(extra)) return badRequest();
    const result = z
      .array(
        z
          .string()
          .min(1)
          .refine(name => !name.includes('\0') && [...name].length <= FIELD_LENGTH.dataKey),
      )
      .min(2)
      .max(MAX_EVENT_VALUE_PROPERTIES)
      .safeParse([propertyName, ...extra]);
    if (!result.success) return badRequest();
    names = result.data;
  }
  const filters = await getQueryFilters(query, websiteId);

  const data = await getEventDataValues(websiteId, eventName, {
    ...filters,
    propertyName: names ?? propertyName,
    dataType,
  });

  return json(data);
}
