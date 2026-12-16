import { Stack } from '@grafana/ui';
import { PasswordEditForm } from '@/app/(main)/settings/security/PasswordEditForm';
import { useLoginQuery, useMessages } from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { TwoFactorDialog } from './TwoFactorDialog';

export function PasswordChangeRequiredModal() {
  const { user, setUser } = useLoginQuery();
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();

  const handleSave = () => {
    setUser({ ...user, passwordChangeRequired: false });
    toast(t(messages.saved));
  };

  return (
    <TwoFactorDialog title={t(labels.changePassword)}>
      <Stack direction="column" gap={2}>
        <p>{t(messages.passwordChangeRequired)}</p>
        <PasswordEditForm required={true} onSave={handleSave} />
      </Stack>
    </TwoFactorDialog>
  );
}
