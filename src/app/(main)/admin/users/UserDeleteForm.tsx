import { Button, Modal } from '@grafana/ui';
import { useDeleteQuery, useMessages, useModified } from '@/components/hooks';

export function UserDeleteForm({
  userId,
  username,
  onSave,
  onClose,
}: {
  userId: string;
  username: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { messages, labels, t, getErrorMessage } = useMessages();
  const { mutate, isPending, error } = useDeleteQuery(`/users/${userId}`);
  const { touch } = useModified();

  const handleConfirm = () => {
    mutate(null, {
      onSuccess: () => {
        touch('users');
        touch(`users:${userId}`);
        onSave?.();
        onClose?.();
      },
    });
  };

  return (
    <>
      <p>{t(messages.confirmDelete, { target: username })}</p>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Modal.ButtonRow>
        <Button variant="secondary" onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button
          variant="destructive"
          data-test="button-confirm"
          disabled={isPending}
          aria-busy={isPending}
          onClick={handleConfirm}
        >
          {t(labels.delete)}
        </Button>
      </Modal.ButtonRow>
    </>
  );
}
