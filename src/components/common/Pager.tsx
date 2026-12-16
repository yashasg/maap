import { Button, Stack } from '@grafana/ui';
import { useMessages } from '@/components/hooks';
import { ChevronLeft, ChevronRight } from '@/components/icons';

export interface PagerProps {
  page: string | number;
  pageSize: string | number;
  count: string | number;
  isCapped?: boolean;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

export function Pager({ page, pageSize, count, isCapped, onPageChange }: PagerProps) {
  const { t, labels } = useMessages();
  const maxPage = pageSize && count ? Math.ceil(+count / +pageSize) : 0;
  const lastPage = +page === maxPage;
  const firstPage = +page === 1;
  const showNavigation = maxPage > 1 || isCapped;

  if (count === 0 || !maxPage) {
    return null;
  }

  const handlePageChange = (value: number) => {
    const nextPage = +page + +value;

    if (nextPage > 0 && nextPage <= maxPage) {
      onPageChange(nextPage);
    }
  };

  const displayCount = isCapped ? `10,000+` : (+count).toLocaleString();

  return (
    <Stack alignItems="center" justifyContent="space-between" gap={1.5} grow={1} wrap>
      <span style={{ color: 'var(--gf-text-secondary)' }}>
        {t(labels.numberOfRecords, { x: displayCount })}
      </span>
      {showNavigation && (
        <Stack alignItems="center" gap={1.5}>
          <span style={{ color: 'var(--gf-text-secondary)', whiteSpace: 'nowrap' }}>
            {t(labels.pageOf, {
              current: page.toLocaleString(),
              total: maxPage.toLocaleString(),
            })}
          </span>
          <Stack gap={0.5}>
            <Button
              variant="secondary"
              aria-label={t(labels.previous)}
              onClick={() => handlePageChange(-1)}
              disabled={firstPage}
            >
              <ChevronLeft size={16} />
            </Button>
            <Button
              variant="secondary"
              aria-label={t('errorTracking.next')}
              onClick={() => handlePageChange(1)}
              disabled={lastPage}
            >
              <ChevronRight size={16} />
            </Button>
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}
