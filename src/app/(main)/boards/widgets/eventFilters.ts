import { DATA_TYPE } from '@/lib/constants';
import { serializeUniversalEventPropertyFilters } from '@/lib/params';
import type { EventFilterSpec, PropertyFilter } from '@/lib/types';

const OPERATOR_LABELS: Record<EventFilterSpec['operator'], string> = {
  eq: '=',
  neq: '!=',
  c: 'contains',
  dnc: 'does not contain',
};

function getFilterDataType(filter: EventFilterSpec) {
  const value = filter.value.trim();

  if (
    filter.dataType === DATA_TYPE.number &&
    (filter.operator === 'eq' || filter.operator === 'neq') &&
    value !== '' &&
    !Number.isNaN(Number(value))
  ) {
    return DATA_TYPE.number;
  }

  return filter.dataType === DATA_TYPE.boolean ? DATA_TYPE.boolean : DATA_TYPE.string;
}

export function describeQueryError(
  error: unknown,
  subject: string,
): { title: string; description: string; retryable: boolean } {
  const status = (error as { status?: number } | null | undefined)?.status;

  if (status === 403) {
    return {
      title: `${subject} unavailable`,
      description: `You do not have access to ${subject.toLocaleLowerCase()} for this app.`,
      retryable: false,
    };
  }

  if (status === 404) {
    return {
      title: `${subject} not found`,
      description: 'The selected app or report could not be found.',
      retryable: false,
    };
  }

  if (status === 429) {
    return {
      title: 'Too many requests',
      description: 'The server is rate limiting requests right now. Wait a moment and try again.',
      retryable: true,
    };
  }

  return {
    title: `Could not load ${subject.toLocaleLowerCase()}`,
    description: 'Check your connection or try again.',
    retryable: true,
  };
}

export function clampWidgetLimit(limit: unknown, fallback = 10, max = 100): number {
  const parsed = Number(limit);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(max, Math.floor(parsed)) : fallback;
}

export function toFiniteCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function sanitizeEventFilters(filters?: EventFilterSpec[] | unknown): EventFilterSpec[] {
  if (!Array.isArray(filters)) {
    return [];
  }

  return filters.flatMap(filter => {
    if (!filter || typeof filter !== 'object') {
      return [];
    }
    const candidate = filter as Partial<EventFilterSpec>;
    const property = typeof candidate.property === 'string' ? candidate.property.trim() : '';
    const value = typeof candidate.value === 'string' ? candidate.value.trim() : '';
    const operator = candidate.operator;

    if (!property || !value || !operator || !(operator in OPERATOR_LABELS)) {
      return [];
    }

    return [{ ...candidate, property, value, operator } as EventFilterSpec];
  });
}

export function toUniversalEventPropertyParams(
  filters: EventFilterSpec[] = [],
  boardFilters: Record<string, string> = {},
  event?: string,
): Record<string, string> {
  const params = { ...boardFilters };
  const properties = serializeUniversalEventPropertyFilters(toPivotPropertyFilters(filters));
  let index = 0;
  for (const value of Object.values(properties)) {
    while (`epf${index}` in params) index++;
    params[`epf${index++}`] = value;
  }
  if (event) {
    let key = 'event';
    for (let i = 1; key in params; i++) key = `event${i}`;
    params[key] = `eq.${event}`;
  }
  return params;
}

export function toPivotPropertyFilters(filters: EventFilterSpec[] = []): PropertyFilter[] {
  return sanitizeEventFilters(filters).map(filter => ({
    propertyName: filter.property,
    operator: filter.operator,
    value: filter.value,
    dataType: getFilterDataType(filter),
  }));
}

export function formatFilterSummary(filters: EventFilterSpec[] = []): string {
  return sanitizeEventFilters(filters)
    .map(filter => `${filter.property} ${OPERATOR_LABELS[filter.operator]} ${filter.value}`)
    .join(' · ');
}

export interface BreakdownRow {
  label: string;
  count: number;
  percent: number;
  isOther?: boolean;
  hiddenCount?: number;
}

export function bucketBreakdownRows(
  rows: Array<{ value: string | null; total: number }>,
  limit: number,
): BreakdownRow[] {
  const totals = new Map<string, number>();

  for (const row of rows) {
    const label = row.value?.trim() || 'Not reported';
    const count = Number(row.total);

    if (Number.isFinite(count) && count >= 0) {
      totals.set(label, (totals.get(label) ?? 0) + count);
    }
  }

  const sorted = [...totals.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
  const safeLimit = clampWidgetLimit(limit, 10, 100);
  const total = sorted.reduce((sum, row) => sum + row.count, 0);
  const visible: Array<Omit<BreakdownRow, 'percent'>> = sorted.slice(0, safeLimit);

  if (sorted.length > safeLimit) {
    visible.push({
      label: 'Other',
      count: sorted.slice(safeLimit).reduce((sum, row) => sum + row.count, 0),
      isOther: true,
      hiddenCount: sorted.length - safeLimit,
    });
  }

  return visible.map(row => ({
    ...row,
    percent: total ? (row.count / total) * 100 : 0,
  }));
}
