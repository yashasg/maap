import { Button, Modal } from '@grafana/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ActionForm } from '@/components/common/ActionForm';
import { useMessages, useModified } from '@/components/hooks';
import { TeamDeleteForm } from './TeamDeleteForm';

export function TeamManage({ teamId }: { teamId: string }) {
  const { t, labels, messages } = useMessages();
  const router = useRouter();
  const { touch } = useModified();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const handleLeave = async () => {
    touch('teams');
    router.push('/settings/teams');
  };

  return (
    <ActionForm label={t(labels.deleteTeam)} description={t(messages.deleteTeamWarning)}>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        {t(labels.delete)}
      </Button>
      <Modal isOpen={open} title={t(labels.deleteTeam)} onDismiss={close}>
        <TeamDeleteForm teamId={teamId} onSave={handleLeave} onClose={close} />
      </Modal>
    </ActionForm>
  );
}
