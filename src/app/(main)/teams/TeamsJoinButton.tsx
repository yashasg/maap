import { useMessages, useModified } from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { UserPlus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { TeamJoinForm } from './TeamJoinForm';

export function TeamsJoinButton() {
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();
  const { touch } = useModified();

  const handleJoin = () => {
    toast(t(messages.saved));
    touch('teams');
  };

  return (
    <DialogButton icon={<UserPlus />} label={t(labels.joinTeam)} width="400px">
      {({ close }) => <TeamJoinForm onSave={handleJoin} onClose={close} />}
    </DialogButton>
  );
}
