import { useMessages } from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { LockKeyhole } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { PasswordEditForm } from './PasswordEditForm';

export function PasswordChangeButton() {
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();

  const handleSave = () => {
    toast(t(messages.saved));
  };

  return (
    <DialogButton icon={<LockKeyhole />} label={t(labels.changePassword)} width="400px">
      {({ close }) => <PasswordEditForm onSave={handleSave} onClose={close} />}
    </DialogButton>
  );
}
