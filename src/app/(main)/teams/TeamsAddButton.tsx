import { clientComponent } from '@/app/clientComponent';
import { useMessages, useModified } from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';

const TeamAddForm = clientComponent(
  async () => (await import('./TeamAddForm')).TeamAddForm,
  <progress aria-label="Loading" />,
);

export function TeamsAddButton({
  onSave,
  isAdmin = false,
}: {
  onSave?: () => void;
  isAdmin?: boolean;
}) {
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();
  const { touch } = useModified();

  const handleSave = async () => {
    toast(t(messages.saved));
    touch('teams');
    onSave?.();
  };

  return (
    <DialogButton variant="primary" icon={<Plus />} label={t(labels.createTeam)} width="400px">
      {({ close }) => <TeamAddForm onSave={handleSave} onClose={close} isAdmin={isAdmin} />}
    </DialogButton>
  );
}
