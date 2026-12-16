import { Button } from '@grafana/ui';
import { Play } from 'lucide-react';
import { useEffect } from 'react';
import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages, useNavigation } from '@/components/hooks';
import type { SessionReplaySummary } from '@/lib/types';
import { clearReplays, setReplays } from '@/store/replays';

function formatDuration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

export function ReplaysTable({
  websiteId,
  ...props
}: Omit<RecordsTableProps<SessionReplaySummary & { distinctIds?: string[] }>, 'columns'> & {
  websiteId: string;
}) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const { router, updateParams } = useNavigation();

  useEffect(() => {
    setReplays(websiteId, 'replays', props.data || []);

    return () => clearReplays(websiteId, 'replays');
  }, [websiteId, props.data]);

  return (
    <RecordsTable
      {...props}
      getRowId={row => row.id}
      columns={[
        {
          id: 'play',
          label: '',
          width: '80px',
          render: row => (
            <Button
              aria-label={t(labels.play)}
              variant="secondary"
              fill="text"
              onClick={() => router.push(updateParams({ replay: row.id }))}
            >
              <Play size={16} aria-hidden />
            </Button>
          ),
        },
        {
          id: 'id',
          label: t(labels.session),
          width: '100px',
          render: row => (
            <Link href={updateParams({ session: row.sessionId })}>
              <Avatar seed={row.sessionId} size={32} />
            </Link>
          ),
        },
        {
          id: 'distinctIds',
          label: t(labels.distinctId),
          width: '200px',
          render: row => (
            <span style={{ overflowWrap: 'anywhere' }}>{row.distinctIds?.join(', ')}</span>
          ),
        },
        {
          id: 'duration',
          label: t(labels.duration),
          width: '100px',
          render: row => formatDuration(row.duration || 0),
        },
        {
          id: 'eventCount',
          label: t(labels.actions),
          width: '80px',
          render: row => row.eventCount,
        },
        {
          id: 'location',
          label: t(labels.location),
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
          id: 'createdAt',
          label: t(labels.recorded),
          width: '160px',
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
      ]}
    />
  );
}
