'use client';
import { Button, Stack, Text } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useLayoutEffect } from 'react';
import {
  useDateParameters,
  useFilterParameters,
  useMessages,
  useModified,
  useNavigation,
} from '@/components/hooks';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';
import { useWebsiteStatsQuery } from '@/components/hooks/queries/useWebsiteStatsQuery';
import { serializeAnalyticsQuery } from '@/lib/analytics-query';
import { formatLongNumber } from '@/lib/format';
import styles from './AppReports.module.css';
import { reportValue, useReportCount } from './overview/useOverview';
import { type AppReport, reportLabelKey } from './sections';

const SUMMARY_STALE_TIME = 60_000;

interface AppSummaryData {
  summary: { users: number; mostUsedSdk: string | null; errors: number | null };
}

function formatScopeRange(startIso: string, endIso: string, timezone: string, locale: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const makeFormatter = (options: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: timezone });
    } catch {
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    }
  };
  const sameYear =
    makeFormatter({ year: 'numeric' }).format(start) ===
    makeFormatter({ year: 'numeric' }).format(end);
  const dayFormatter = makeFormatter(
    sameYear
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' },
  );
  const startLabel = dayFormatter.format(start);
  const endLabel = dayFormatter.format(end);
  return startLabel === endLabel ? startLabel : `${startLabel}–${endLabel}`;
}

function formatTimezoneLabel(timezone: string, locale: string) {
  try {
    const parts = new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      timeZoneName: 'longGeneric',
    }).formatToParts(new Date());
    return parts.find(part => part.type === 'timeZoneName')?.value ?? timezone;
  } catch {
    return timezone;
  }
}

export function AppReportHeader({
  websiteId,
  name,
  nativeApp = true,
  screen = 'overview',
  showSummary = true,
}: {
  websiteId: string;
  name: string;
  nativeApp?: boolean;
  screen?: AppReport;
  showSummary?: boolean;
}) {
  const t = useTranslations('appReportsNav');
  const locale = useLocale();
  const { query, router, updateParams } = useNavigation();
  const { startDate, endDate, timezone } = useDateParameters();
  const testTag = query.tag === 'test' || query.tag === 'eq.test';
  const testMode = query.testMode === 'true' || testTag;
  const report = t(reportLabelKey(screen));
  const pageTitle = name ? `${report} — ${name} | Maap` : `${report} | Maap`;

  // Update the shell's existing title before Next announces the route.
  useLayoutEffect(() => {
    if (!nativeApp) return;
    const previous = document.title;
    document.title = pageTitle;
    return () => {
      if (document.title === pageTitle) document.title = previous;
    };
  }, [nativeApp, pageTitle]);

  const scopeParts = [
    formatScopeRange(startDate, endDate, timezone, locale),
    formatTimezoneLabel(timezone, locale),
  ].filter(Boolean);

  return (
    <header>
      {testMode && (
        <div role="status" data-scope="test" className={styles.testBanner} lang={t('language')}>
          <strong>{t('test-banner-title')}</strong>
          <span>{t('test-banner-detail')}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              router.push(
                updateParams({
                  testMode: undefined,
                  tag: testTag ? undefined : query.tag,
                  page: undefined,
                }),
              )
            }
          >
            {t('exit-test-mode')}
          </Button>
        </div>
      )}
      <div className={styles.masthead}>
        <Stack wrap="wrap" alignItems="baseline" justifyContent="space-between" rowGap={0.5}>
          <Stack wrap="wrap" alignItems="baseline" minWidth={0} rowGap={0}>
            <Text element="h1" variant="h4" weight="medium">
              {name}
            </Text>
            {nativeApp && screen === 'overview' && (
              <Text color="secondary" lang={t('language')}>
                {report}
              </Text>
            )}
          </Stack>
          <Text
            element="p"
            data-test="masthead-scope"
            variant="bodySmall"
            color={testMode ? 'warning' : 'secondary'}
            weight={testMode ? 'medium' : 'regular'}
          >
            {scopeParts.join(' · ')} ·{' '}
            <span lang={t('language')}>{t(testMode ? 'scope-test' : 'scope-release')}</span>
          </Text>
        </Stack>
        {showSummary &&
          (nativeApp ? (
            <AppSummary websiteId={websiteId} summaryOnly={screen !== 'overview'} />
          ) : (
            <WebsiteSummary websiteId={websiteId} />
          ))}
      </div>
    </header>
  );
}

function WebsiteSummary({ websiteId }: { websiteId: string }) {
  const { t, labels, getErrorMessage } = useMessages();
  const tNav = useTranslations('appReportsNav');
  const { data, error, refetch, isFetching } = useWebsiteStatsQuery({ websiteId });
  if (error) {
    return (
      <div role="status" className={styles.summaryError}>
        <span>{getErrorMessage(error)}</span>
        <Button variant="secondary" disabled={isFetching} onClick={() => refetch()}>
          {tNav('retry')}
        </Button>
      </div>
    );
  }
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
  const count = useReportCount();
  const queryClient = useQueryClient();
  const { startAt, endAt, timezone, unit } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const { modified } = useModified('websites:app-reports');
  const path = 'app-reports/overview';

  const cachedOverview = summaryOnly
    ? queryClient.getQueryState<AppSummaryData>([
        `websites:${path}`,
        {
          websiteId,
          ...serializeAnalyticsQuery({ startAt, endAt, timezone, unit, ...filters }, path),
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

  const { data, error, refetch, isFetching } = useAnalyticsQuery<AppSummaryData>(
    path,
    summaryOnly ? { websiteId, summaryOnly: 'true' } : { websiteId },
    {
      staleTime: SUMMARY_STALE_TIME,
      ...cachedSummary,
    },
  );
  const summary = data?.summary;

  if (error) {
    return (
      <div role="status" className={styles.summaryError} lang={t('language')}>
        <span>{t('summary-error-detail')}</span>
        <Button variant="secondary" disabled={isFetching} onClick={() => refetch()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  return (
    <dl aria-busy={!summary} lang={t('language')}>
      <div>
        <dt title={t('users-definition')}>
          {t('users')}
          <Text element="p" variant="bodySmall" color="secondary">
            {t('users-definition')}
          </Text>
        </dt>
        <dd>{summary ? count(summary.users) : '—'}</dd>
      </div>
      <div>
        <dt>{t('most-used-sdk')}</dt>
        <dd>
          <bdi>{summary ? reportValue(summary.mostUsedSdk, t('unknown')) : '—'}</bdi>
        </dd>
      </div>
      <div>
        <dt>{t('errors')}</dt>
        <dd>
          {!summary ? '—' : summary.errors != null ? count(summary.errors) : t('not-available')}
        </dd>
      </div>
    </dl>
  );
}
