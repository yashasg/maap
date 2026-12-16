import { clientComponent } from '@/app/clientComponent';
import { useMessages, useModified } from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';

const TeamMemberAddForm = clientComponent(
  async () => (await import('./TeamMemberAddForm')).TeamMemberAddForm,
  <progress aria-label="Loading" />,
);

export function TeamsMemberAddButton({
  teamId,
  onSave,
}: {
  teamId: string;
  onSave?: () => void;
  isAdmin?: boolean;
}) {
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();
  const { touch } = useModified();

  const handleSave = async () => {
    toast(t(messages.saved));
    touch('teams:members');
    onSave?.();
  };

  return (
    <DialogButton icon={<Plus />} label={t(labels.addMember)} width="400px">
      {({ close }) => <TeamMemberAddForm teamId={teamId} onSave={handleSave} onClose={close} />}
    </DialogButton>
  );
}
