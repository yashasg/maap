import { TeamMemberEditButton } from '@/app/(main)/teams/[teamId]/TeamMemberEditButton';
import { TeamMemberRemoveButton } from '@/app/(main)/teams/[teamId]/TeamMemberRemoveButton';
import Link from '@/components/common/Link';
import {
  type RecordColumn,
  RecordsTable,
  type RecordsTableProps,
} from '@/components/common/RecordsTable';
import { SortableLabel } from '@/components/common/SortableLabel';
import { useMessages } from '@/components/hooks';
import { ROLES } from '@/lib/constants';

type RowData = {
  id: string;
  name: string;
  domain: string;
  createUser?: { username: string };
  role?: string;
  user?: { id: string; username: string };
};
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export function TeamWebsitesTable({
  teamId,
  data = [],
  displayMode,
  allowEdit,
}: TableProps & {
  teamId: string;
  allowEdit: boolean;
}) {
  const { t, labels } = useMessages();

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'name',
      label: <SortableLabel label={t(labels.name)} sortKey="name" />,
      render: row => <Link href={`/teams/${teamId}/websites/${row.id}`}>{row.name}</Link>,
    },
    {
      id: 'domain',
      label: <SortableLabel label={t(labels.domain)} sortKey="domain" />,
      render: row => row.domain,
    },
    { id: 'createdBy', label: t(labels.createdBy), render: row => row?.createUser?.username },
  ];
  if (allowEdit)
    columns.push({
      id: 'action',
      align: 'end',
      render: row => {
        if (row?.role === ROLES.teamOwner) {
          return null;
        }

        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TeamMemberEditButton teamId={teamId} userId={row?.user?.id} role={row?.role} />
            <TeamMemberRemoveButton
              teamId={teamId}
              userId={row?.user?.id}
              userName={row?.user?.username}
            />
          </div>
        );
      },
    });
  return (
    <RecordsTable
      data={data}
      displayMode={displayMode}
      columns={columns}
      getRowId={row => row.id}
    />
  );
}
