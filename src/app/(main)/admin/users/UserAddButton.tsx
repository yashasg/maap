import { clientComponent } from '@/app/clientComponent';
import { useMessages, useModified } from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';

const UserAddForm = clientComponent(
  async () => (await import('./UserAddForm')).UserAddForm,
  <progress aria-label="Loading" />,
);

export function UserAddButton({ onSave }: { onSave?: () => void }) {
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();
  const { touch } = useModified();

  const handleSave = () => {
    toast(t(messages.saved));
    touch('users');
    onSave?.();
  };

  return (
    <DialogButton
      variant="primary"
      data-test="button-create-user"
      icon={<Plus />}
      label={t(labels.createUser)}
      width="400px"
    >
      {({ close }) => <UserAddForm onSave={handleSave} onClose={close} />}
    </DialogButton>
  );
}
