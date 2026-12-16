import { Button } from '@grafana/ui';
import { useState } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useMessages, usePixelSharesQuery } from '@/components/hooks';
import { SimpleShareCreateForm } from '@/components/share/SimpleShareCreateForm';
import { SimpleSharesTable } from '@/components/share/SimpleSharesTable';

export function PixelShareForm({ pixelId }: { pixelId: string }) {
  const { data, error, isLoading } = usePixelSharesQuery({ pixelId });
  const shares = data?.data || [];
  const hasShares = shares.length > 0;

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      <PixelShareFormContent pixelId={pixelId} hasShares={hasShares} shares={shares} />
    </LoadingPanel>
  );
}

function PixelShareFormContent({
  pixelId,
  hasShares,
  shares,
}: {
  pixelId: string;
  hasShares: boolean;
  shares: any[];
}) {
  const { t, labels, messages } = useMessages();
  const [isCreating, setIsCreating] = useState(false);
  const showCreateForm = isCreating;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 600 }}>{t(labels.share)}</h2>
        {!isCreating && (
          <Button icon="plus" onClick={() => setIsCreating(true)}>
            {t(labels.add)}
          </Button>
        )}
      </div>
      {showCreateForm && (
        <SimpleShareCreateForm
          createPath={`/pixels/${pixelId}/shares`}
          onSave={() => setIsCreating(false)}
          onCancel={() => setIsCreating(false)}
        />
      )}
      {hasShares && <span>{t(messages.shareUrl)}</span>}
      {!showCreateForm &&
        (hasShares ? (
          <SimpleSharesTable data={shares} />
        ) : (
          <span style={{ color: 'var(--zen-fg-muted)' }}>{t(messages.noDataAvailable)}</span>
        ))}
    </div>
  );
}
