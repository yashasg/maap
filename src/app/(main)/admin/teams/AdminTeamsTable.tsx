import { Modal } from '@grafana/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import {
  type RecordColumn,
  RecordsTable,
  type RecordsTableProps,
} from '@/components/common/RecordsTable';
import { SortableLabel } from '@/components/common/SortableLabel';
import { useMessages } from '@/components/hooks';
import { Edit, Trash } from '@/components/icons';
import { MenuButton } from '@/components/input/MenuButton';
import { ROLES } from '@/lib/constants';
import { TeamDeleteForm } from '../../teams/[teamId]/TeamDeleteForm';

type RowData = {
  id: string;
  name: string;
  createdAt: string;
  members?: { role: string; user?: { id: string; username: string } }[];
  _count?: { members: number; websites: number };
};
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export function AdminTeamsTable({
  data = [],
  showActions = true,
  displayMode,
}: TableProps & { showActions?: boolean }) {
  const { t, labels } = useMessages();
  const router = useRouter();
  const [deleteTeam, setDeleteTeam] = useState<string | null>(null);

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'name',
      label: <SortableLabel label={t(labels.name)} sortKey="name" />,
      width: '1fr',
      render: row => <Link href={`/admin/teams/${row.id}`}>{row.name}</Link>,
    },
    {
      id: 'members',
      label: t(labels.members),
      width: '140px',
      render: row => row?._count?.members,
    },
    {
      id: 'websites',
      label: t(labels.websites),
      width: '140px',
      render: row => row?._count?.websites,
    },
    {
      id: 'owner',
      label: t(labels.owner),
      render: row => {
        const owner = row?.members?.find(({ role }) => role === ROLES.teamOwner)?.user;

        return (
          <span
            title={owner?.username}
            style={{
              display: 'block',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {owner && <Link href={`/admin/users/${owner.id}`}>{owner.username}</Link>}
          </span>
        );
      },
    },
    {
      id: 'created',
      label: (
        <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
      ),
      width: '160px',
      render: row => <DateDistance date={new Date(row.createdAt)} />,
    },
  ];
  if (showActions)
    columns.push({
      id: 'action',
      align: 'end',
      width: '50px',
      render: row => {
        const { id } = row;

        return (
          <MenuButton
            items={[
              {
                id: 'edit',
                label: t(labels.edit),
                icon: <Edit size={16} />,
                onAction: () => router.push(`/admin/teams/${id}`),
                'data-test': 'link-button-edit',
              },
              {
                id: 'delete',
                label: t(labels.delete),
                icon: <Trash size={16} />,
                onAction: () => setDeleteTeam(id),
                'data-test': 'link-button-delete',
              },
            ]}
          />
        );
      },
    });
  return (
    <>
      <RecordsTable
        data={data}
        displayMode={displayMode}
        columns={columns}
        getRowId={row => row.id}
      />
      {deleteTeam && (
        <Modal isOpen title={t(labels.deleteTeam)} onDismiss={() => setDeleteTeam(null)}>
          <TeamDeleteForm teamId={deleteTeam} onClose={() => setDeleteTeam(null)} />
        </Modal>
      )}
    </>
  );
}
