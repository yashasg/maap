import { Button } from '@grafana/ui';
import { Play } from 'lucide-react';
import { DateDistance } from '@/components/common/DateDistance';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { useMessages } from '@/components/hooks';
import type { SessionReplaySummary } from '@/lib/types';

function formatDuration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

export function SessionReplaysTable({
  onPlay,
  selectedId,
  ...props
}: Omit<RecordsTableProps<SessionReplaySummary>, 'columns'> & {
  onPlay: (id: string) => void;
  selectedId?: string;
}) {
  const { t, labels } = useMessages();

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
              variant={row.id === selectedId ? 'primary' : 'secondary'}
              fill={row.id === selectedId ? 'solid' : 'text'}
              aria-pressed={row.id === selectedId}
              onClick={() => onPlay(row.id)}
            >
              <Play size={16} aria-hidden />
            </Button>
          ),
        },
        { id: 'id', label: t(labels.replayId), render: row => row.id },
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
          id: 'createdAt',
          label: t(labels.recorded),
          width: '160px',
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
      ]}
    />
  );
}
