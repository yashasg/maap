import { Button, Stack, Text } from '@grafana/ui';
import { useState } from 'react';
import { PageLoading } from '@/app/PageLoading';
import { formatAnnotationDate } from '@/components/charts/ChartAnnotationMarkers';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import { Pager } from '@/components/common/Pager';
import { RecordsTable } from '@/components/common/RecordsTable';
import {
  useLocale,
  useMessages,
  useMobile,
  useNavigation,
  useShare,
  useTimezone,
  useWebsiteAnnotationsQuery,
} from '@/components/hooks';
import { Edit, Plus } from '@/components/icons';
import { FilterButtons } from '@/components/input/FilterButtons';
import { type AnnotationRange, getAnnotationDateRangeValue } from '@/lib/annotations';
import { AnnotationDeleteButton } from './AnnotationDeleteButton';
import { type Annotation, AnnotationEditForm } from './AnnotationEditForm';

const PAGE_SIZE = 20;

const RANGE_FILTER = 'range';
const ALL_FILTER = 'all';

type View = { mode: 'list' } | { mode: 'add' } | { mode: 'edit'; annotation: Annotation };

export function AnnotationsModal({
  websiteId,
  range,
  onClose,
}: {
  websiteId: string;
  range: AnnotationRange;
  onClose?: () => void;
}) {
  const { t, labels } = useMessages();
  const { locale } = useLocale();
  const { fromUtc } = useTimezone();
  const { isMobile } = useMobile();
  const share = useShare();
  const { router, updateParams } = useNavigation();
  const [view, setView] = useState<View>({ mode: 'list' });
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState(RANGE_FILTER);
  const { data, isLoading } = useWebsiteAnnotationsQuery(websiteId, {
    page,
    pageSize: PAGE_SIZE,
    ...(filter === RANGE_FILTER && range),
  });

  const showList = () => setView({ mode: 'list' });

  const toLocalDate = (annotation: Annotation) => fromUtc(new Date(annotation.date));

  const handleFilterChange = (value: string) => {
    setFilter(value);
    setPage(1);
  };

  const handleSelect = (annotation: Annotation) => {
    router.push(
      updateParams({
        date: getAnnotationDateRangeValue(toLocalDate(annotation), annotation.allDay),
        offset: undefined,
      }),
    );
    onClose?.();
  };

  if (view.mode !== 'list') {
    return (
      <Stack direction="column" gap={1.5}>
        <Text element="h2" variant="h3">
          {t(labels.notes)}
        </Text>
        <AnnotationEditForm
          websiteId={websiteId}
          annotation={view.mode === 'edit' ? view.annotation : undefined}
          onSave={showList}
          onClose={showList}
        />
      </Stack>
    );
  }

  if (isLoading && !data) {
    return <PageLoading />;
  }

  const rows: Annotation[] = data?.data || [];

  return (
    <Stack direction="column" gap={1.5} grow={1}>
      <Stack gap={0} alignItems="center" justifyContent="space-between">
        <Text element="h2" variant="h3">
          {t(labels.notes)}
        </Text>
        {!share && (
          <Button variant="primary" onClick={() => setView({ mode: 'add' })}>
            <Plus />
            {t(labels.addNote)}
          </Button>
        )}
      </Stack>
      <FilterButtons
        value={filter}
        onChange={handleFilterChange}
        items={[
          { id: RANGE_FILTER, label: `${t(labels.current)} ${t(labels.dateRange)}` },
          { id: ALL_FILTER, label: `${t(labels.all)} ${t(labels.notes)}` },
        ]}
      />
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <RecordsTable
          data={rows}
          displayMode={isMobile ? 'cards' : 'table'}
          getRowId={row => row.id}
          columns={[
            {
              id: 'date',
              label: t(labels.date),
              width: '200px',
              render: (row: Annotation) => (
                <Button onClick={() => handleSelect(row)}>
                  {formatAnnotationDate(
                    { id: row.id, date: toLocalDate(row), label: row.note, allDay: row.allDay },
                    locale,
                  )}
                </Button>
              ),
            },
            {
              id: 'note',
              label: t(labels.note),
              render: (row: Annotation) => (
                <span style={{ whiteSpace: 'pre-wrap' }}>
                  <Text>{row.note}</Text>
                </span>
              ),
            },
            ...(!share
              ? [
                  {
                    id: 'action',
                    align: 'end' as const,
                    width: '100px',
                    render: (row: Annotation) => (
                      <Stack gap={0}>
                        <Button
                          variant="secondary"
                          fill="text"
                          aria-label={t(labels.edit)}
                          onClick={() => setView({ mode: 'edit', annotation: row })}
                        >
                          <IconLabel icon={<Edit />} />
                        </Button>
                        <AnnotationDeleteButton annotationId={row.id} websiteId={websiteId} />
                      </Stack>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}
      {data?.count > PAGE_SIZE && (
        <Pager page={page} pageSize={PAGE_SIZE} count={data.count} onPageChange={setPage} />
      )}
      {onClose && (
        <div style={{ display: 'flex', marginTop: 'auto', justifyContent: 'flex-end' }}>
          <Button onClick={onClose}>{t(labels.close)}</Button>
        </div>
      )}
    </Stack>
  );
}
