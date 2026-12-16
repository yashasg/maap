import { Button, Modal, Stack } from '@grafana/ui';
import { useState } from 'react';
import { ActionForm } from '@/components/common/ActionForm';
import {
  useLoginQuery,
  useMessages,
  useModified,
  useNavigation,
  useUserTeamsQuery,
} from '@/components/hooks';
import { ROLES } from '@/lib/constants';
import { WebsiteDeleteForm } from './WebsiteDeleteForm';
import { WebsiteResetForm } from './WebsiteResetForm';
import { WebsiteTransferForm } from './WebsiteTransferForm';

export function WebsiteData({ websiteId, onSave }: { websiteId: string; onSave?: () => void }) {
  const { t, labels, messages } = useMessages();
  const [action, setAction] = useState<'transfer' | 'reset' | 'delete' | null>(null);
  const close = () => setAction(null);
  const { user } = useLoginQuery();
  const { touch } = useModified();
  const { router, pathname, teamId, renderUrl } = useNavigation();
  const { data: teams } = useUserTeamsQuery(user.id);
  const isAdmin = pathname.startsWith('/admin');

  const canTransferWebsite =
    (
      (!teamId &&
        teams?.data?.filter(({ members }) =>
          members.find(
            ({ role, userId }) =>
              [ROLES.teamOwner, ROLES.teamManager].includes(role) && userId === user.id,
          ),
        )) ||
      []
    ).length > 0 ||
    (teamId &&
      !!teams?.data
        ?.find(({ id }) => id === teamId)
        ?.members.find(({ role, userId }) => role === ROLES.teamOwner && userId === user.id));

  const handleSave = () => {
    touch('websites');
    onSave?.();
    router.push(renderUrl(`/websites`));
  };

  const handleReset = async () => {
    onSave?.();
  };

  return (
    <Stack direction="column" gap={3}>
      {!isAdmin && (
        <ActionForm label={t(labels.transferWebsite)} description={t(messages.transferWebsite)}>
          <Button
            variant="secondary"
            disabled={!canTransferWebsite}
            onClick={() => setAction('transfer')}
          >
            {t(labels.transfer)}
          </Button>
          <Modal
            title={t(labels.transferWebsite)}
            isOpen={canTransferWebsite && action === 'transfer'}
            onDismiss={close}
          >
            <WebsiteTransferForm websiteId={websiteId} onSave={handleSave} onClose={close} />
          </Modal>
        </ActionForm>
      )}

      <ActionForm label={t(labels.resetWebsite)} description={t(messages.resetWebsiteWarning)}>
        <Button variant="secondary" onClick={() => setAction('reset')}>
          {t(labels.reset)}
        </Button>
        <Modal title={t(labels.resetWebsite)} isOpen={action === 'reset'} onDismiss={close}>
          <WebsiteResetForm websiteId={websiteId} onSave={handleReset} onClose={close} />
        </Modal>
      </ActionForm>

      <ActionForm label={t(labels.deleteWebsite)} description={t(messages.deleteWebsiteWarning)}>
        <Button data-test="button-delete" variant="destructive" onClick={() => setAction('delete')}>
          {t(labels.delete)}
        </Button>
        <Modal title={t(labels.deleteWebsite)} isOpen={action === 'delete'} onDismiss={close}>
          <WebsiteDeleteForm websiteId={websiteId} onSave={handleSave} onClose={close} />
        </Modal>
      </ActionForm>
    </Stack>
  );
}
