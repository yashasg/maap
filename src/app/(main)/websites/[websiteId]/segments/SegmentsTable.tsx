import { Stack } from '@grafana/ui';
import { SegmentDeleteButton } from '@/app/(main)/websites/[websiteId]/segments/SegmentDeleteButton';
import { SegmentEditButton } from '@/app/(main)/websites/[websiteId]/segments/SegmentEditButton';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { useMessages, useNavigation } from '@/components/hooks';
import type { Segment } from '@/generated/prisma/client';

export function SegmentsTable(props: Omit<RecordsTableProps<Segment>, 'columns'>) {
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
            <Link href={renderUrl(`/websites/${websiteId}?segment=${row.id}`, false)}>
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
            const { id, name } = row;

            return (
              <Stack gap={0}>
                <SegmentEditButton segmentId={id} websiteId={websiteId} />
                <SegmentDeleteButton segmentId={id} websiteId={websiteId} name={name} />
              </Stack>
            );
          },
        },
      ]}
    />
  );
}
