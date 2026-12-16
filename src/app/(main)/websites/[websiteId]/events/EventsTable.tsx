import { Button, Text, Toggletip } from '@grafana/ui';
import { clientComponent } from '@/app/clientComponent';
import { DateDistance } from '@/components/common/DateDistance';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages, useNavigation } from '@/components/hooks';
import { Eye } from '@/components/icons';
import { EventData } from '@/components/metrics/EventData';
import { Lightning } from '@/components/svg';
import type { WebsiteEvent } from '@/lib/types';

const Avatar = clientComponent(
  async () => (await import('@/components/common/Avatar')).Avatar,
  <span style={{ display: 'inline-block', width: 32, height: 32 }} />,
);

export function EventsTable(props: Omit<RecordsTableProps<WebsiteEvent>, 'columns'>) {
  const { t, labels } = useMessages();
  const { updateParams } = useNavigation();
  const { formatValue } = useFormat();

  const renderLink = (label: string, hostname: string) => {
    return (
      <a
        href={`//${hostname}${label}`}
        style={{ fontWeight: 'bold' }}
        target="_blank"
        rel="noreferrer noopener"
      >
        {label}
      </a>
    );
  };

  return (
    <RecordsTable
      {...props}
      getRowId={row => row.id}
      columns={[
        {
          id: 'event',
          label: t(labels.event),
          width: '2fr',
          render: row => {
            return (
              <div style={{ display: 'flex', gap: 8, minWidth: 0, alignItems: 'center' }}>
                <div style={{ display: 'flex', flexShrink: 0 }}>
                  <IconLabel
                    icon={row.eventName ? <Lightning /> : <Eye />}
                    label={t(row.eventName ? labels.triggeredEvent : labels.viewedPage)}
                    labelProps={{ wrap: 'nowrap' }}
                  />
                </div>
                <div style={{ display: 'flex', gap: 12, minWidth: 0, alignItems: 'center' }}>
                  <span style={{ display: 'flex', minWidth: 0, maxWidth: '300px' }}>
                    <Text weight="bold" title={row.eventName || row.urlPath} truncate>
                      {row.eventName || renderLink(row.urlPath, row.hostname)}
                    </Text>
                  </span>
                  {!!row.hasData && (
                    <Toggletip
                      title={t(labels.eventData)}
                      placement="right"
                      content={<EventData websiteId={row.websiteId} eventId={row.id} />}
                    >
                      <Button
                        variant="secondary"
                        fill="text"
                        icon="file-alt"
                        aria-label={t(labels.eventData)}
                      />
                    </Toggletip>
                  )}
                </div>
              </div>
            );
          },
        },
        {
          id: 'session',
          label: t(labels.session),
          width: '80px',
          render: row => {
            return (
              <Link href={updateParams({ session: row.sessionId })} aria-label={t(labels.session)}>
                <Avatar seed={row.sessionId} size={32} />
              </Link>
            );
          },
        },
        {
          id: 'location',
          label: t(labels.location),
          render: row => (
            <TypeIcon type="country" value={row.country}>
              {row.city ? `${row.city}, ` : ''} {formatValue(row.country, 'country')}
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
          id: 'created',
          width: '140px',
          label: t(labels.created),
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
      ]}
    />
  );
}
