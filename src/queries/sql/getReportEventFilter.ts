import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';

export function getReportEventFilter(filters: QueryFilters, alias: 'e' | 'e_prev' | 'we' = 'e') {
  return filters.eventPropertyFilters?.length
    ? prisma.getEventPropertyFilterQuery(filters.eventPropertyFilters, filters.timezone, alias)
    : { sql: '', params: {} };
}
