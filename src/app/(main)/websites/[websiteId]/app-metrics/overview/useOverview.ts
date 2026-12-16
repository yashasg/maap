import { useDateParameters, useDateRange, useNavigation } from '@/components/hooks';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';

export interface BreakdownValue {
  value: string;
  users: number;
}

export interface AppOverviewData {
  identity: 'clientUser';
  range: {
    startAt: string;
    endAt: string;
    timezone: string;
  };
  summary: {
    users: number;
    usersLastHour: number;
    events: number;
    errors: number | null;
    mostUsedSdk: string | null;
  };
  dailyUsers: Array<{ x: string; y: number | null }>;
  retention: Array<{
    day: number;
    eligibleUsers: number;
    returningUsers: number;
    percentage: number | null;
  }>;
  dimensions: {
    sdkName: BreakdownValue[];
    sdkVersion: BreakdownValue[];
    appVersion: BreakdownValue[];
    buildNumber: BreakdownValue[];
    systemVersion: BreakdownValue[];
  };
}

// Subscribe above the lazy screen so both periods start while the plot loads.
export function useOverview(websiteId: string) {
  const { query: params } = useNavigation();
  const dates = useDateParameters();
  const { dateCompare, hasComparison, isAllTime } = useDateRange({ timezone: dates.timezone });
  const compareMode = params.compare === 'prev' || params.compare === 'yoy' ? params.compare : null;
  const isComparing = Boolean(compareMode && !isAllTime && hasComparison);
  const query = useAnalyticsQuery<AppOverviewData>(
    'app-reports/overview',
    { websiteId },
    { staleTime: 60_000 },
  );
  const compareQuery = useAnalyticsQuery<AppOverviewData>(
    'app-reports/overview',
    {
      websiteId,
      comparison: 'true',
      startDate: dateCompare.startDate,
      endDate: dateCompare.endDate,
    },
    { staleTime: 60_000, enabled: isComparing },
  );
  const refreshing = query.isFetching || compareQuery.isFetching;
  const refresh = () => {
    query.refetch({ cancelRefetch: false });
    if (isComparing) compareQuery.refetch({ cancelRefetch: false });
  };
  return { query, compareQuery, compareMode, isComparing, refresh, refreshing, dates };
}
