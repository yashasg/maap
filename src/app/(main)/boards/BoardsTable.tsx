import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import {
  type RecordColumn,
  RecordsTable,
  type RecordsTableProps,
} from '@/components/common/RecordsTable';
import { SortableLabel } from '@/components/common/SortableLabel';
import { useMessages, useNavigation } from '@/components/hooks';
import { BoardDeleteButton } from './BoardDeleteButton';
import { BoardDesignButton } from './BoardDesignButton';
import { BoardEditButton } from './BoardEditButton';

type RowData = { id: string; name: string; description?: string; type?: string; createdAt: string };
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export function BoardsTable(props: TableProps) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'name',
      label: <SortableLabel label={t(labels.name)} sortKey="name" />,
      render: ({ id, name }) => {
        return <Link href={renderUrl(`/boards/${id}`)}>{name}</Link>;
      },
    },
    {
      id: 'description',
      label: <SortableLabel label={t(labels.description)} sortKey="description" />,
      render: row => row.description,
    },
    {
      id: 'type',
      label: <SortableLabel label={t(labels.boardType)} sortKey="type" />,
      render: ({ type }) => (type ? type.charAt(0).toUpperCase() + type.slice(1) : ''),
    },
    {
      id: 'created',
      label: (
        <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
      ),
      width: '200px',
      render: row => <DateDistance date={new Date(row.createdAt)} />,
    },
    {
      id: 'action',
      align: 'end',
      width: '100px',
      render: ({ id, name }) => {
        return (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <BoardDesignButton boardId={id} />
            <BoardEditButton boardId={id} />
            <BoardDeleteButton boardId={id} name={name} />
          </div>
        );
      },
    },
  ];

  return <RecordsTable {...props} columns={columns} getRowId={row => row.id} />;
}
