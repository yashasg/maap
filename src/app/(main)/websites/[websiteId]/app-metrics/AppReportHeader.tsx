'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  useDateParameters,
  useFilterParameters,
  useMessages,
  useModified,
} from '@/components/hooks';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';
import { useWebsiteStatsQuery } from '@/components/hooks/queries/useWebsiteStatsQuery';
import { serializeAnalyticsQuery } from '@/lib/analytics-query';
import { formatLongNumber } from '@/lib/format';
import styles from './AppReports.module.css';

const SUMMARY_STALE_TIME = 60_000;

interface AppSummaryData {
  summary: { users: number; mostUsedSdk: string | null; errors: number | null };
}

export function AppReportHeader({
  websiteId,
  name,
  nativeApp = true,
  summaryOnly = false,
}: {
  websiteId: string;
  name: string;
  nativeApp?: boolean;
  summaryOnly?: boolean;
}) {
  return (
    <header className={styles.masthead}>
      <h1>{name}</h1>
      {nativeApp ? (
        <AppSummary websiteId={websiteId} summaryOnly={summaryOnly} />
      ) : (
        <WebsiteSummary websiteId={websiteId} />
      )}
    </header>
  );
}

function WebsiteSummary({ websiteId }: { websiteId: string }) {
  const { t, labels, getErrorMessage } = useMessages();
  const { data, error } = useWebsiteStatsQuery({ websiteId });
  if (error) return <p role="status">{getErrorMessage(error)}</p>;
  return (
    <dl aria-busy={!data}>
      {[
        [t(labels.visitors), data?.visitors],
        [t(labels.visits), data?.visits],
        [t(labels.views), data?.pageviews],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{typeof value === 'number' ? formatLongNumber(value) : '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function AppSummary({ websiteId, summaryOnly }: { websiteId: string; summaryOnly: boolean }) {
  const t = useTranslations('appReportsNav');
  const queryClient = useQueryClient();
  const { startAt, endAt, timezone, unit } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const { modified } = useModified('websites:app-reports');

  const cachedOverview = summaryOnly
    ? queryClient.getQueryState<AppSummaryData>([
        'websites:app-reports/overview',
        {
          websiteId,
          ...serializeAnalyticsQuery({ startAt, endAt, timezone, unit, ...filters }),
          modified,
        },
      ])
    : undefined;

  const cachedSummary =
    cachedOverview?.data?.summary && cachedOverview.dataUpdatedAt
      ? {
          initialData: { summary: cachedOverview.data.summary },
          initialDataUpdatedAt: cachedOverview.dataUpdatedAt,
        }
      : undefined;

  const { data, error } = useAnalyticsQuery<AppSummaryData>(
    'app-reports/overview',
    summaryOnly ? { websiteId, summaryOnly: 'true' } : { websiteId },
    {
      staleTime: SUMMARY_STALE_TIME,
      ...cachedSummary,
    },
  );
  const summary = data?.summary;
  return error ? (
    <p role="status">{t('summary-error')}</p>
  ) : (
    <dl aria-busy={!summary}>
      <div>
        <dt>{t('users')}</dt>
        <dd>{summary ? formatLongNumber(summary.users) : '—'}</dd>
      </div>
      <div>
        <dt>{t('most-used-sdk')}</dt>
        <dd>{summary ? (summary.mostUsedSdk ?? t('unknown')) : '—'}</dd>
      </div>
      <div>
        <dt>{t('errors')}</dt>
        <dd>
          {summary
            ? summary.errors == null
              ? t('not-available')
              : formatLongNumber(summary.errors)
            : '—'}
        </dd>
      </div>
    </dl>
  );
}
