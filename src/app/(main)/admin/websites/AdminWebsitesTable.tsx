import { Modal } from '@grafana/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { WebsiteDeleteForm } from '@/app/(main)/websites/[websiteId]/settings/WebsiteDeleteForm';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import {
  type RecordColumn,
  RecordsTable,
  type RecordsTableProps,
} from '@/components/common/RecordsTable';
import { SortableLabel } from '@/components/common/SortableLabel';
import { useMessages } from '@/components/hooks';
import { Edit, Trash, Users } from '@/components/icons';
import { MenuButton } from '@/components/input/MenuButton';
import { decodePunycodeDomain } from '@/lib/format';

type RowData = {
  id: string;
  name: string;
  domain: string;
  createdAt: string;
  team?: { id: string; name: string };
  user?: { id: string; username: string };
};
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export function AdminWebsitesTable({ data = [], displayMode }: TableProps) {
  const { t, labels } = useMessages();
  const router = useRouter();
  const [deleteWebsite, setDeleteWebsite] = useState<string | null>(null);

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'name',
      label: <SortableLabel label={t(labels.name)} sortKey="name" />,
      render: row => (
        <span
          style={{
            display: 'block',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          <Link href={`/admin/websites/${row.id}`}>{row.name}</Link>
        </span>
      ),
    },
    {
      id: 'domain',
      label: <SortableLabel label={t(labels.domain)} sortKey="domain" />,
      render: row => (
        <span
          style={{
            display: 'block',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {decodePunycodeDomain(row.domain)}
        </span>
      ),
    },
    {
      id: 'owner',
      label: t(labels.owner),
      render: row => {
        if (row?.team) {
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={16} aria-hidden />
              <span
                style={{
                  display: 'block',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                <Link href={`/admin/teams/${row?.team?.id}`}>{row?.team?.name}</Link>
              </span>
            </div>
          );
        }
        return (
          <span
            style={{
              display: 'block',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            <Link href={`/admin/users/${row?.user?.id}`}>{row?.user?.username}</Link>
          </span>
        );
      },
    },
    {
      id: 'created',
      label: (
        <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
      ),
      width: '180px',
      render: row => <DateDistance date={new Date(row.createdAt)} />,
    },
    {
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
                onAction: () => router.push(`/admin/websites/${id}`),
                'data-test': 'link-button-edit',
              },
              {
                id: 'delete',
                label: t(labels.delete),
                icon: <Trash size={16} />,
                onAction: () => setDeleteWebsite(id),
                'data-test': 'link-button-delete',
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <>
      <RecordsTable
        data={data}
        displayMode={displayMode}
        columns={columns}
        getRowId={row => row.id}
      />
      {deleteWebsite && (
        <Modal isOpen title={t(labels.deleteWebsite)} onDismiss={() => setDeleteWebsite(null)}>
          <WebsiteDeleteForm websiteId={deleteWebsite} onClose={() => setDeleteWebsite(null)} />
        </Modal>
      )}
    </>
  );
}
