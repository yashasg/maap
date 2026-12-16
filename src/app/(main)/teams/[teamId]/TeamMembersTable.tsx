import {
  type RecordColumn,
  RecordsTable,
  type RecordsTableProps,
} from '@/components/common/RecordsTable';
import { useMessages } from '@/components/hooks';
import { ROLES } from '@/lib/constants';
import { TeamMemberEditButton } from './TeamMemberEditButton';
import { TeamMemberRemoveButton } from './TeamMemberRemoveButton';

type RowData = { role: string; user: { id: string; username: string } };
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export function TeamMembersTable({
  data = [],
  displayMode,
  teamId,
  allowEdit = false,
}: TableProps & {
  teamId: string;
  allowEdit: boolean;
}) {
  const { t, labels } = useMessages();

  const roles = {
    [ROLES.teamOwner]: t(labels.teamOwner),
    [ROLES.teamManager]: t(labels.teamManager),
    [ROLES.teamMember]: t(labels.teamMember),
    [ROLES.teamViewOnly]: t(labels.viewOnly),
  };

  const columns: RecordColumn<RowData>[] = [
    { id: 'username', label: t(labels.username), render: row => row?.user?.username },
    { id: 'role', label: t(labels.role), render: row => roles[row?.role] },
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
      getRowId={row => row.user.id}
    />
  );
}
