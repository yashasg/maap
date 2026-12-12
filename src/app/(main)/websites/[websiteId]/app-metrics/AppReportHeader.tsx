'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import Link from '@/components/common/Link';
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

const SUMMARY_STALE_TIME = 60_000;

interface AppSummaryData {
  summary: { users: number; mostUsedSdk: string | null; errors: number | null };
}

function formatScopeRange(startIso: string, endIso: string, timezone: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const makeFormatter = (options: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat(undefined, { ...options, timeZone: timezone });
    } catch {
      return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' });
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

function formatTimezoneLabel(timezone: string) {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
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
  summaryOnly = false,
}: {
  websiteId: string;
  name: string;
  nativeApp?: boolean;
  summaryOnly?: boolean;
}) {
  const t = useTranslations('appReportsNav');
  const { query, router, updateParams } = useNavigation();
  const { startDate, endDate, timezone } = useDateParameters();
  const testTag = query.tag === 'test' || query.tag === 'eq.test';
  const testMode = query.testMode === 'true' || testTag;
  const isOverview = nativeApp && !summaryOnly;

  useEffect(() => {
    if (!isOverview) return;
    document.title = name ? `${t('Overview')} — ${name} | Maap` : `${t('Overview')} | Maap`;
  }, [isOverview, name, t]);

  const scopeParts = [
    formatScopeRange(startDate, endDate, timezone),
    formatTimezoneLabel(timezone),
    testMode ? t('scope-test') : t('scope-release'),
  ].filter(Boolean);

  return (
    <>
      {testMode && (
        <div
          role="status"
          data-scope="test"
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem 0.75rem',
            width: '100%',
            padding: '0.5rem var(--report-gutter, 1.25rem)',
            background: 'var(--zen-status-error)',
            color: '#fff',
            fontSize: '0.8125rem',
            lineHeight: 1.4,
            boxSizing: 'border-box',
          }}
        >
          <strong>{t('test-banner-title')}</strong>
          <span>{t('test-banner-detail')}</span>
          <button
            type="button"
            onClick={() =>
              router.push(
                updateParams({
                  testMode: undefined,
                  tag: testTag ? undefined : query.tag,
                  page: undefined,
                }),
              )
            }
            style={{
              minHeight: '1.75rem',
              padding: '0.125rem 0.625rem',
              border: '1px solid rgba(255, 255, 255, 0.7)',
              borderRadius: '999px',
              background: 'transparent',
              color: '#fff',
              cursor: 'pointer',
              font: 'inherit',
              fontWeight: 600,
            }}
          >
            {t('exit-test-mode')}
          </button>
        </div>
      )}
      <header className={styles.masthead}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '0.5rem 1.25rem',
          }}
        >
          <div
            style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.625rem' }}
          >
            <h1>{name}</h1>
            {isOverview && (
              <span
                style={{
                  fontSize: '0.9375rem',
                  fontWeight: 600,
                  color: 'var(--zen-fg-muted)',
                }}
              >
                {t('Overview')}
              </span>
            )}
          </div>
          <p
            data-test="masthead-scope"
            style={{
              margin: 0,
              minWidth: 0,
              overflowWrap: 'anywhere',
              fontSize: '0.8125rem',
              fontWeight: testMode ? 600 : 500,
              color: testMode ? 'var(--zen-status-error)' : 'var(--zen-fg-muted)',
            }}
          >
            {scopeParts.join(' · ')}
          </p>
        </div>
        {nativeApp ? (
          <AppSummary websiteId={websiteId} summaryOnly={summaryOnly} />
        ) : (
          <WebsiteSummary websiteId={websiteId} />
        )}
      </header>
    </>
  );
}

function WebsiteSummary({ websiteId }: { websiteId: string }) {
  const { t, labels, getErrorMessage } = useMessages();
  const tNav = useTranslations('appReportsNav');
  const { data, error, refetch, isFetching } = useWebsiteStatsQuery({ websiteId });
  if (error) {
    return (
      <div
        role="status"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.75rem',
          marginTop: '0.75rem',
          fontSize: '0.875rem',
          color: 'var(--zen-fg-muted)',
        }}
      >
        <span>{getErrorMessage(error)}</span>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => refetch()}
          style={{
            minHeight: '2rem',
            padding: '0.25rem 0.75rem',
            border: '1px solid var(--zen-border-strong)',
            borderRadius: '0.375rem',
            background: 'var(--zen-surface)',
            color: 'var(--zen-fg)',
            cursor: 'pointer',
            font: 'inherit',
            fontWeight: 600,
          }}
        >
          {tNav('retry')}
        </button>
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
  const queryClient = useQueryClient();
  const { renderUrl } = useNavigation();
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

  const { data, error, refetch, isFetching } = useAnalyticsQuery<AppSummaryData>(
    'app-reports/overview',
    summaryOnly ? { websiteId, summaryOnly: 'true' } : { websiteId },
    {
      staleTime: SUMMARY_STALE_TIME,
      ...cachedSummary,
    },
  );
  const summary = data?.summary;
  const errorsHref = renderUrl(`/websites/${websiteId}/app-reports/errors`, {
    page: undefined,
    search: undefined,
  });
  const setupHref = renderUrl(`/websites/${websiteId}/app-reports/setup`, {
    page: undefined,
    search: undefined,
  });

  if (error) {
    return (
      <div
        role="status"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.75rem',
          marginTop: '0.75rem',
          fontSize: '0.875rem',
          color: 'var(--zen-fg-muted)',
        }}
      >
        <span>{t('summary-error-detail')}</span>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => refetch()}
          style={{
            minHeight: '2rem',
            padding: '0.25rem 0.75rem',
            border: '1px solid var(--zen-border-strong)',
            borderRadius: '0.375rem',
            background: 'var(--zen-surface)',
            color: 'var(--zen-fg)',
            cursor: 'pointer',
            font: 'inherit',
            fontWeight: 600,
          }}
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  return (
    <dl aria-busy={!summary}>
      <div>
        <dt title={t('users-definition')}>
          {t('users')}
          <span
            style={{
              display: 'block',
              fontSize: '0.75rem',
              fontWeight: 400,
              color: 'var(--zen-fg-muted)',
            }}
          >
            {t('users-definition')}
          </span>
        </dt>
        <dd>{summary ? formatLongNumber(summary.users) : '—'}</dd>
      </div>
      <div>
        <dt>{t('most-used-sdk')}</dt>
        <dd>{summary ? (summary.mostUsedSdk ?? t('unknown')) : '—'}</dd>
      </div>
      <div>
        <dt>{t('errors')}</dt>
        <dd>
          {!summary ? (
            '—'
          ) : summary.errors != null ? (
            formatLongNumber(summary.errors)
          ) : summary.users === 0 ? (
            <span
              style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.375rem', fontWeight: 500 }}
            >
              <span>{t('errors-no-sdk-data')}</span>
              <Link
                href={setupHref}
                style={{ textDecoration: 'underline', textUnderlineOffset: '2px' }}
              >
                {t('open-setup')}
              </Link>
            </span>
          ) : (
            <span
              style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.375rem', fontWeight: 500 }}
            >
              <span>{t('errors-tracked-separately')}</span>
              <Link
                href={errorsHref}
                style={{ textDecoration: 'underline', textUnderlineOffset: '2px' }}
              >
                {t('view-errors')}
              </Link>
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}
