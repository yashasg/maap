import { Column, Grid, Row } from '@umami/react-zen';
import { useFilterScope } from '@/components/hooks/useFilterScope';
import { ExportButton } from '@/components/input/ExportButton';
import { FilterBar } from '@/components/input/FilterBar';
import { MonthFilter } from '@/components/input/MonthFilter';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import { PlatformFilter, WebsiteFilterButton } from '@/components/input/WebsiteFilterButton';
import { isPropertyPath } from './app-metrics/report-layout';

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
  const showDateFilter =
    allowDateFilter && !isPropertyPath(pathname, websiteId ?? currentWebsiteId);

  const showActions = showDateFilter || allowDownload || allowMonthFilter;
  const columns = 'minmax(0, 1fr)';
  if (!showFilter && !showActions) return null;

  return (
    <Column gap>
      <Grid columns={{ base: columns, md: showActions ? `${columns} auto` : columns }} gap>
        <Row alignItems="center" wrap="wrap" gap="4" minWidth="0">
          {showFilter && (
            <WebsiteFilterButton websiteId={websiteId} allowBounceFilter={allowBounceFilter} />
          )}
          {showFilter && isDashboard && websiteId && <PlatformFilter websiteId={websiteId} />}
        </Row>
        {showActions && (
          <Row alignItems="center" justifyContent={{ base: 'flex-start', md: 'flex-end' }}>
            {showDateFilter && (
              <WebsiteDateFilter websiteId={websiteId} allowCompare={allowCompare} />
            )}
            {allowDownload && <ExportButton websiteId={websiteId} />}
            {allowMonthFilter && <MonthFilter />}
          </Row>
        )}
      </Grid>
      {showFilter && <FilterBar websiteId={websiteId} />}
    </Column>
  );
}
