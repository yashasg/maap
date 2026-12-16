import { Button, Modal } from '@grafana/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useLoginQuery, useMessages, useModified } from '@/components/hooks';
import { TeamLeaveForm } from './TeamLeaveForm';

export function TeamLeaveButton({ teamId, teamName }: { teamId: string; teamName: string }) {
  const { t, labels } = useMessages();
  const router = useRouter();
  const { user } = useLoginQuery();
  const { touch } = useModified();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const handleLeave = async () => {
    touch('teams');
    router.push('/settings/teams');
  };

  return (
    <>
      <Button variant="secondary" icon="signout" onClick={() => setOpen(true)}>
        {t(labels.leave)}
      </Button>
      <Modal isOpen={open} title={t(labels.leaveTeam)} onDismiss={close}>
        <TeamLeaveForm
          teamId={teamId}
          userId={user.id}
          teamName={teamName}
          onSave={handleLeave}
          onClose={close}
        />
      </Modal>
    </>
  );
}
