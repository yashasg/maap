import { Button, Modal } from '@grafana/ui';
import { useState } from 'react';
import { useLoginQuery, useMessages } from '@/components/hooks';
import { UserDeleteForm } from './UserDeleteForm';

export function UserDeleteButton({
  userId,
  username,
  onDelete,
}: {
  userId: string;
  username: string;
  onDelete?: () => void;
}) {
  const { t, labels } = useMessages();
  const { user } = useLoginQuery();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <Button
        disabled={userId === user?.id}
        data-test="button-delete"
        variant="destructive"
        icon="trash-alt"
        onClick={() => setOpen(true)}
      >
        {t(labels.delete)}
      </Button>
      <Modal isOpen={open} title={t(labels.deleteUser)} onDismiss={close}>
        <UserDeleteForm userId={userId} username={username} onSave={onDelete} onClose={close} />
      </Modal>
    </>
  );
}
