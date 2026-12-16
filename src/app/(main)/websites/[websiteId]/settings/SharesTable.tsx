import { Button, Modal, Stack } from '@grafana/ui';
import { useState } from 'react';
import { ConfirmationForm } from '@/components/common/ConfirmationForm';
import { useDeleteQuery, useMessages, useModified } from '@/components/hooks';
import { SharedSharesTable } from '@/components/share/SharedSharesTable';
import { ShareEditForm } from './ShareEditForm';

export function SharesTable({ data = [] }: { data?: any[] }) {
  const { t, labels } = useMessages();
  const [editShareId, setEditShareId] = useState<string | null>(null);
  const [deleteShare, setDeleteShare] = useState<{ id: string; slug: string } | null>(null);

  return (
    <>
      <SharedSharesTable
        data={data}
        renderActions={({ id, slug }) => (
          <Stack gap={0}>
            <Button
              variant="secondary"
              fill="text"
              icon="edit"
              aria-label={t(labels.edit)}
              onClick={() => setEditShareId(id)}
            />
            <Button
              variant="secondary"
              fill="text"
              icon="trash-alt"
              aria-label={t(labels.delete)}
              onClick={() => setDeleteShare({ id, slug })}
            />
          </Stack>
        )}
      />
      <Modal isOpen={!!editShareId} title={t(labels.share)} onDismiss={() => setEditShareId(null)}>
        {editShareId && (
          <ShareEditForm shareId={editShareId} onClose={() => setEditShareId(null)} />
        )}
      </Modal>
      {deleteShare && (
        <ShareDeleteDialog
          share={deleteShare}
          onClose={() => setDeleteShare(null)}
          title={t(labels.confirm)}
          deleteLabel={t(labels.delete)}
        />
      )}
    </>
  );
}

function ShareDeleteDialog({
  share,
  onClose,
  title,
  deleteLabel,
}: {
  share: { id: string; slug: string } | null;
  onClose: () => void;
  title: string;
  deleteLabel: string;
}) {
  const { t, messages, getErrorMessage } = useMessages();
  const { mutateAsync, isPending, error } = useDeleteQuery(`/share/id/${share.id}`);
  const { touch } = useModified();

  const handleConfirm = async () => {
    if (!share) {
      return;
    }

    await mutateAsync(null, {
      onSuccess: () => {
        touch('shares');
        onClose();
      },
    });
  };

  return (
    <Modal title={title} isOpen={!!share} onDismiss={onClose}>
      {share && (
        <ConfirmationForm
          message={t.rich(messages.confirmRemove, {
            target: share.slug,
            b: chunks => <b>{chunks}</b>,
          })}
          isLoading={isPending}
          error={getErrorMessage(error)}
          onConfirm={handleConfirm}
          onClose={onClose}
          buttonLabel={deleteLabel}
          buttonVariant="danger"
        />
      )}
    </Modal>
  );
}
