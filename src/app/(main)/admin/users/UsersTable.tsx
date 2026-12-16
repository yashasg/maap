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
import { UserDeleteForm } from './UserDeleteForm';

type RowData = {
  id: string;
  username: string;
  role: string;
  createdAt: string;
  _count: { websites: number };
};
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export function UsersTable({
  data = [],
  showActions = true,
  displayMode,
}: TableProps & { showActions?: boolean }) {
  const { t, labels } = useMessages();
  const router = useRouter();
  const [deleteUser, setDeleteUser] = useState<RowData | null>(null);

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'username',
      label: <SortableLabel label={t(labels.username)} sortKey="username" />,
      width: '2fr',
      render: row => <Link href={`/admin/users/${row.id}`}>{row.username}</Link>,
    },
    {
      id: 'role',
      label: <SortableLabel label={t(labels.role)} sortKey="role" />,
      render: row =>
        t(labels[Object.keys(ROLES).find(key => ROLES[key] === row.role)] || labels.unknown),
    },
    { id: 'websites', label: t(labels.websites), render: row => row._count.websites },
    {
      id: 'created',
      label: (
        <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
      ),
      render: row => <DateDistance date={new Date(row.createdAt)} />,
    },
  ];
  if (showActions)
    columns.push({
      id: 'action',
      align: 'end',
      width: '100px',
      render: row => {
        const { id } = row;

        return (
          <MenuButton
            items={[
              {
                id: 'edit',
                label: t(labels.edit),
                icon: <Edit size={16} />,
                onAction: () => router.push(`/admin/users/${id}`),
                'data-test': 'link-button-edit',
              },
              {
                id: 'delete',
                label: t(labels.delete),
                icon: <Trash size={16} />,
                onAction: () => setDeleteUser(row),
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
      {deleteUser && (
        <Modal isOpen title={t(labels.deleteUser)} onDismiss={() => setDeleteUser(null)}>
          <UserDeleteForm
            userId={deleteUser.id}
            username={deleteUser.username}
            onClose={() => setDeleteUser(null)}
          />
        </Modal>
      )}
    </>
  );
}
