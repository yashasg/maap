import { Stack } from '@grafana/ui';
import { clientComponent } from '@/app/clientComponent';
import { useFilterScope } from '@/components/hooks/useFilterScope';
import { ExportButton } from '@/components/input/ExportButton';
import { FilterBar } from '@/components/input/FilterBar';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import { PlatformFilter, WebsiteFilterButton } from '@/components/input/WebsiteFilterButton';
import { isPropertyPath } from './app-metrics/report-layout';
import styles from './WebsiteControls.module.css';

const MonthFilter = clientComponent(
  async () => (await import('@/components/input/MonthFilter')).MonthFilter,
  <progress aria-label="Loading" style={{ height: 32 }} />,
);

export function WebsiteControls({
  websiteId,
  allowFilter = true,
  allowBounceFilter = false,
  allowDateFilter = true,
  allowMonthFilter,
  allowDownload = false,
  allowCompare = false,
}: {
  websiteId?: string;
  allowFilter?: boolean;
  allowBounceFilter?: boolean;
  allowDateFilter?: boolean;
  allowMonthFilter?: boolean;
  allowDownload?: boolean;
  allowCompare?: boolean;
}) {
  const {
    pathname,
    websiteId: currentWebsiteId,
    isDashboard,
    allowFilter: canFilter,
  } = useFilterScope();
  const showFilter = allowFilter && canFilter;
  const showPlatform = showFilter && isDashboard && !!websiteId;
  const showDateFilter =
    allowDateFilter && !isPropertyPath(pathname, websiteId ?? currentWebsiteId);

  const showActions = showDateFilter || allowDownload || allowMonthFilter;
  if (!showFilter && !showActions) return null;

  return (
    <Stack direction="column" gap={1.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} gap={1.5} justifyContent="flex-end">
        {showFilter && (
          <div className={showPlatform ? styles.dashboard : styles.filters}>
            <WebsiteFilterButton websiteId={websiteId} allowBounceFilter={allowBounceFilter} />
            {showPlatform && <PlatformFilter websiteId={websiteId} />}
          </div>
        )}
        {showActions && (
          <Stack gap={0} alignItems="center" shrink={0}>
            {showDateFilter && (
              <WebsiteDateFilter websiteId={websiteId} allowCompare={allowCompare} />
            )}
            {allowDownload && <ExportButton websiteId={websiteId} />}
            {allowMonthFilter && <MonthFilter />}
          </Stack>
        )}
      </Stack>
      {showFilter && <FilterBar websiteId={websiteId} />}
    </Stack>
  );
}
