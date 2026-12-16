import type { ReactNode } from 'react';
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
  members?: { role: string; user?: { username: string } }[];
  _count?: { members: number; websites: number };
};
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export interface TeamsTableProps extends TableProps {
  renderLink?: (row: RowData) => ReactNode;
}

export function TeamsTable({ renderLink, ...props }: TeamsTableProps) {
  const { t, labels } = useMessages();

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'name',
      label: <SortableLabel label={t(labels.name)} sortKey="name" />,
      render: row => (renderLink ? renderLink(row) : row.name),
    },
    {
      id: 'owner',
      label: t(labels.owner),
      render: row => row?.members?.find(({ role }) => role === ROLES.teamOwner)?.user?.username,
    },
    { id: 'members', label: t(labels.members), align: 'end', render: row => row?._count?.members },
    {
      id: 'websites',
      label: t(labels.websites),
      align: 'end',
      render: row => row?._count?.websites,
    },
  ];

  return <RecordsTable {...props} columns={columns} getRowId={row => row.id} />;
}
