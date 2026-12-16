import { Stack } from '@grafana/ui';
import { CohortDeleteButton } from '@/app/(main)/websites/[websiteId]/cohorts/CohortDeleteButton';
import { CohortEditButton } from '@/app/(main)/websites/[websiteId]/cohorts/CohortEditButton';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { useMessages, useNavigation } from '@/components/hooks';
import type { Segment } from '@/generated/prisma/client';
import { filtersObjectToArray } from '@/lib/params';
import type { QueryFilters } from '@/lib/types';

type CohortRow = Pick<Segment, 'id' | 'name' | 'createdAt'> & { parameters: QueryFilters };

export function CohortsTable(props: Omit<RecordsTableProps<CohortRow>, 'columns'>) {
  const { t, labels } = useMessages();
  const { websiteId, renderUrl } = useNavigation();

  return (
    <RecordsTable
      {...props}
      getRowId={row => row.id}
      columns={[
        {
          id: 'name',
          label: t(labels.name),
          render: row => (
            <Link href={renderUrl(`/websites/${websiteId}?cohort=${row.id}`, false)}>
              {row.name}
            </Link>
          ),
        },
        {
          id: 'created',
          label: t(labels.created),
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
        {
          id: 'action',
          align: 'end',
          width: '100px',
          render: row => {
            const { id, name, parameters } = row;

            return (
              <Stack gap={0}>
                <CohortEditButton
                  cohortId={id}
                  websiteId={websiteId}
                  filters={filtersObjectToArray(parameters)}
                />
                <CohortDeleteButton cohortId={id} websiteId={websiteId} name={name} />
              </Stack>
            );
          },
        },
      ]}
    />
  );
}
