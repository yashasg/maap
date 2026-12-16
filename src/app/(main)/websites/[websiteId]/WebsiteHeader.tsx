import { InlineSwitch, Stack } from '@grafana/ui';
import { isSameDay } from 'date-fns';
import { Favicon } from '@/components/common/Favicon';
import { IconLabel } from '@/components/common/IconLabel';
import { LinkButton } from '@/components/common/LinkButton';
import { PageHeader } from '@/components/common/PageHeader';
import {
  useDateRange,
  useFilters,
  useLocale,
  useMessages,
  useNavigation,
  useTimezone,
  useWebsite,
} from '@/components/hooks';
import { Edit } from '@/components/icons';
import { ActiveUsers } from '@/components/metrics/ActiveUsers';
import { detectPlatform } from '../WebsiteAddForm';

function formatDateSpan(startDate: Date, endDate: Date, locale?: string) {
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return '';
  }
  const sameDay = isSameDay(startDate, endDate);
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const full = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (sameDay) {
    return full.format(startDate);
  }

  const startFmt = sameYear
    ? new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
    : full;

  return `${startFmt.format(startDate)} – ${full.format(endDate)}`;
}

export interface WebsiteScopeOptions {
  name?: string;
  domain?: string;
  includePropertyName?: boolean;
  startDate: Date;
  endDate: Date;
  isAllTime?: boolean;
  compareStartDate?: Date;
  compareEndDate?: Date;
  hasComparison?: boolean;
  isTestMode?: boolean;
  filterLabels?: string[];
  locale?: string;
}

export function formatWebsiteScope({
  name,
  domain,
  includePropertyName = true,
  startDate,
  endDate,
  isAllTime = false,
  compareStartDate,
  compareEndDate,
  hasComparison = false,
  isTestMode = false,
  filterLabels = [],
  locale,
}: WebsiteScopeOptions) {
  const parts: string[] = [];

  if (includePropertyName && name) {
    parts.push(domain && domain !== name ? `${name} (${domain})` : name);
  } else if (!includePropertyName && domain && domain !== name) {
    parts.push(domain);
  }

  parts.push(isAllTime ? 'All time' : formatDateSpan(startDate, endDate, locale));

  if (!isAllTime && hasComparison && compareStartDate && compareEndDate) {
    parts.push(`compared with ${formatDateSpan(compareStartDate, compareEndDate, locale)}`);
  }

  if (isTestMode) {
    parts.push('Test traffic only');
  }

  if (filterLabels.length > 0) {
    const preview = filterLabels.slice(0, 3).join(', ');
    const suffix = filterLabels.length > 3 ? ', …' : '';
    const noun = filterLabels.length === 1 ? 'filter' : 'filters';
    parts.push(`${filterLabels.length} ${noun} active (${preview}${suffix})`);
  } else if (!isTestMode) {
    parts.push('All visitors');
  }

  return parts.join(' · ');
}

export function useWebsiteScopeSummary(includePropertyName = true) {
  const website = useWebsite();
  const { query } = useNavigation();
  const { locale } = useLocale();
  const { timezone } = useTimezone();
  const { dateRange, dateCompare, isAllTime, hasComparison } = useDateRange({ timezone });
  const { filters, sessionPropertyFilters, eventPropertyFilters } = useFilters();
  const isTestMode = query.testMode === 'true' || query.tag === 'test' || query.tag === 'eq.test';

  const activeFilterLabels = [
    ...filters
      .filter(f => !(isTestMode && f.type === 'tag' && f.value === 'test'))
      .map(f => f.label || f.type),
    ...sessionPropertyFilters.map(f => f.propertyName),
    ...eventPropertyFilters.map(f => f.propertyName),
  ];

  return formatWebsiteScope({
    name: website?.name,
    domain: website?.domain,
    includePropertyName,
    startDate: dateRange.startDate,
    endDate: dateRange.endDate,
    isAllTime,
    compareStartDate: dateCompare?.startDate,
    compareEndDate: dateCompare?.endDate,
    hasComparison,
    isTestMode,
    filterLabels: activeFilterLabels,
    locale,
  });
}

export function WebsiteHeader({
  showActions,
  allowLink = true,
}: {
  showActions?: boolean;
  allowLink?: boolean;
}) {
  const website = useWebsite();
  const { renderUrl, pathname, router, updateParams, query } = useNavigation();
  const appReports =
    pathname.includes('/app-reports/') ||
    (pathname.replace(/\/$/, '').endsWith(`/websites/${website.id}`) &&
      !!website.domain &&
      detectPlatform(website.domain) !== 'website');
  const isSettings = !appReports && pathname.endsWith('/settings');
  const isTestMode = query.testMode === 'true' || query.tag === 'test' || query.tag === 'eq.test';
  const scopeSummary = useWebsiteScopeSummary(false);

  const { t, labels } = useMessages();

  if (isSettings) {
    return null;
  }

  return (
    <PageHeader
      title={website.name}
      description={appReports ? undefined : scopeSummary}
      icon={<Favicon domain={website.domain} />}
      titleHref={allowLink ? renderUrl(`/websites/${website.id}`, false) : undefined}
    >
      <Stack gap={3} alignItems="center" wrap="wrap">
        {!appReports && (
          <InlineSwitch
            value={isTestMode}
            showLabel
            transparent
            label="Test Mode"
            aria-label="Test Mode"
            onChange={event =>
              router.push(
                updateParams({
                  testMode: event.currentTarget.checked ? 'true' : undefined,
                  tag: query.tag === 'test' || query.tag === 'eq.test' ? undefined : query.tag,
                }),
              )
            }
          />
        )}
        {!appReports && <ActiveUsers websiteId={website.id} allowLink={allowLink} />}

        {showActions && (
          <LinkButton
            href={renderUrl(
              `/websites/${website.id}/${appReports ? 'app-reports/settings' : 'settings'}`,
            )}
          >
            <IconLabel icon={<Edit />}>{t(labels.edit)}</IconLabel>
          </LinkButton>
        )}
      </Stack>
    </PageHeader>
  );
}
