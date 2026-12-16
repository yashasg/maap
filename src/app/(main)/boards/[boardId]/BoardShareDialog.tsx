import { Button, Text } from '@grafana/ui';
import { useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useBoardSharesQuery, useMessages } from '@/components/hooks';
import { BoardShareCreateForm } from './BoardShareCreateForm';
import { BoardSharesTable } from './BoardSharesTable';

export function BoardShareDialog({ boardId }: { boardId: string }) {
  const { data, error, isLoading } = useBoardSharesQuery({ boardId });
  const shares = data?.data || [];
  const hasShares = shares.length > 0;

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      <BoardShareDialogContent boardId={boardId} hasShares={hasShares} shares={shares} />
    </LoadingPanel>
  );
}

function BoardShareDialogContent({
  boardId,
  hasShares,
  shares,
}: {
  boardId: string;
  hasShares: boolean;
  shares: any[];
}) {
  const { t, labels, messages } = useMessages();
  const [isCreating, setIsCreating] = useState(false);
  const showCreateForm = isCreating;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text element="h2" variant="h6">
          {t(labels.share)}
        </Text>
        {!isCreating && (
          <Button icon="plus" onClick={() => setIsCreating(true)}>
            {t(labels.add)}
          </Button>
        )}
      </div>
      {showCreateForm && (
        <BoardShareCreateForm
          boardId={boardId}
          onSave={() => setIsCreating(false)}
          onCancel={() => setIsCreating(false)}
        />
      )}
      {hasShares && <span>{t(messages.shareUrl)}</span>}
      {!showCreateForm && (hasShares ? <BoardSharesTable data={shares} /> : <Empty />)}
    </div>
  );
}
