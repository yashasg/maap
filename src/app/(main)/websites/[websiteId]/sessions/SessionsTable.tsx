import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages } from '@/components/hooks';
import type { WebsiteSession } from '@/lib/types';

export function SessionsTable({
  websiteId,
  getSessionHref,
  ...props
}: Omit<RecordsTableProps<WebsiteSession>, 'columns'> & {
  websiteId: string;
  getSessionHref?: (row: WebsiteSession) => string;
}) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();

  return (
    <RecordsTable
      {...props}
      getRowId={row => row.id}
      columns={[
        {
          id: 'id',
          label: t(labels.session),
          width: '100px',
          render: row => (
            <Link
              href={
                getSessionHref ? getSessionHref(row) : `/websites/${websiteId}/sessions/${row.id}`
              }
              scroll={getSessionHref ? false : undefined}
            >
              <Avatar seed={row.id} size={32} />
            </Link>
          ),
        },
        { id: 'visits', label: t(labels.visits), width: '80px', render: row => row.visits },
        { id: 'views', label: t(labels.views), width: '80px', render: row => row.views },
        { id: 'events', label: t(labels.events), width: '80px', render: row => row.events },
        {
          id: 'location',
          label: t(labels.location),
          width: '200px',
          render: row => (
            <TypeIcon type="country" value={row.country}>
              {row.city ? `${row.city}, ` : ''}
              {formatValue(row.country, 'country')}
            </TypeIcon>
          ),
        },
        {
          id: 'browser',
          label: t(labels.browser),
          width: '140px',
          render: row => (
            <TypeIcon type="browser" value={row.browser}>
              {formatValue(row.browser, 'browser')}
            </TypeIcon>
          ),
        },
        {
          id: 'os',
          label: t(labels.os),
          width: '140px',
          render: row => (
            <TypeIcon type="os" value={row.os}>
              {formatValue(row.os, 'os')}
            </TypeIcon>
          ),
        },
        {
          id: 'device',
          label: t(labels.device),
          width: '140px',
          render: row => (
            <TypeIcon type="device" value={row.device}>
              {formatValue(row.device, 'device')}
            </TypeIcon>
          ),
        },
        {
          id: 'lastAt',
          label: t(labels.lastSeen),
          width: '140px',
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
      ]}
    />
  );
}
