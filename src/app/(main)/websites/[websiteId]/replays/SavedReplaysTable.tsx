import { Button } from '@grafana/ui';
import { Play } from 'lucide-react';
import { useEffect } from 'react';
import { DateDistance } from '@/components/common/DateDistance';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { useMessages, useNavigation } from '@/components/hooks';
import { clearReplays, setReplays } from '@/store/replays';

export function SavedReplaysTable({
  websiteId,
  ...props
}: Omit<
  RecordsTableProps<{
    id: string;
    visitId: string;
    name: string;
    createdAt: string;
    distinctIds?: string[];
  }>,
  'columns'
> & { websiteId: string }) {
  const { t, labels } = useMessages();
  const { router, updateParams } = useNavigation();

  useEffect(() => {
    setReplays(websiteId, 'saved', props.data || []);

    return () => clearReplays(websiteId, 'saved');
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
              onClick={() => router.push(updateParams({ replay: row.visitId }))}
            >
              <Play size={16} aria-hidden />
            </Button>
          ),
        },
        { id: 'name', label: t(labels.name), render: row => row.name },
        {
          id: 'distinctIds',
          label: t(labels.distinctId),
          width: '200px',
          render: row => (
            <span style={{ overflowWrap: 'anywhere' }}>{row.distinctIds?.join(', ')}</span>
          ),
        },
        { id: 'visitId', label: t(labels.replayId), render: row => row.visitId },
        {
          id: 'createdAt',
          label: t(labels.created),
          width: '160px',
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
      ]}
    />
  );
}
