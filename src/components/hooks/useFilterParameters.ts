import { useMemo } from 'react';
import { DATA_TYPE, FILTER_COLUMNS } from '@/lib/constants';
import { normalizeTimezone } from '@/lib/date';
import {
  parseUniversalEventPropertyFilters,
  serializeUniversalEventPropertyFilters,
} from '@/lib/params';
import { useApp } from '@/store/app';
import { useFilterScope } from './useFilterScope';

export function useFilterParameters({
  includePagination = true,
  includeComparison = false,
  excludeEventProperty,
}: {
  includePagination?: boolean;
  includeComparison?: boolean;
  excludeEventProperty?: string;
} = {}) {
  const { query, allowFilter, allowEventProperties, isDashboard } = useFilterScope();
  const omittedProperty = isDashboard && allowEventProperties && excludeEventProperty;
  const timezone = useApp(state => state.timezone);

  return useMemo(() => {
    const filterParams: Record<string, any> = {};

    if (allowFilter) {
      for (const key of Object.keys(query)) {
        const baseName = key.replace(/\d+$/, '');
        if (
          FILTER_COLUMNS[baseName] ||
          /^spf\d+$/.test(key) ||
          (allowEventProperties && !omittedProperty && /^epf\d+$/.test(key))
        ) {
          filterParams[key] = query[key];
        }
      }
      if (omittedProperty) {
        // Reindex so a platform switch doesn't change the lookup's cache key.
        const remaining = parseUniversalEventPropertyFilters(query).filter(
          filter => filter.propertyName !== omittedProperty,
        );
        Object.assign(filterParams, serializeUniversalEventPropertyFilters(remaining));
      }
      if (
        isDashboard &&
        includeComparison &&
        (query.compare === 'prev' || query.compare === 'yoy')
      ) {
        filterParams.compare = query.compare;
      }
      // Even widgets without date buckets must interpret property dates in the report timezone.
      if (
        isDashboard &&
        Object.keys(filterParams).some(
          key => /^epf\d+$/.test(key) && filterParams[key].startsWith(`${DATA_TYPE.date}.`),
        )
      ) {
        filterParams.timezone = normalizeTimezone(timezone);
      }
      if (query.testMode === 'true' && filterParams.tag === undefined) {
        filterParams.tag = 'test';
      }
    }

    const params = {
      ...filterParams,
      search: query.search,
      segment: allowFilter ? query.segment : undefined,
      cohort: allowFilter ? query.cohort : undefined,
      excludeBounce: allowFilter ? query.excludeBounce : undefined,
      match: allowFilter ? query.match : undefined,
    } as Record<string, any>;

    if (includePagination) {
      params.page = query.page;
      params.pageSize = query.pageSize;
    }

    return params;
  }, [
    allowFilter,
    allowEventProperties,
    omittedProperty,
    includePagination,
    includeComparison,
    isDashboard,
    query,
    timezone,
  ]);
}
