import { Button, Stack } from '@grafana/ui';
import { useState } from 'react';
import { clientComponent } from '@/app/clientComponent';
import { IconLabel } from '@/components/common/IconLabel';
import { useConfig, useMessages, useModified } from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { WebsiteAddForm } from './WebsiteAddForm';

const WebsiteTrackingCode = clientComponent(
  async () => (await import('./[websiteId]/settings/WebsiteTrackingCode')).WebsiteTrackingCode,
);

export function WebsiteAddButton({
  teamId,
  onSave,
  label,
}: {
  teamId: string;
  onSave?: () => void;
  label?: string;
}) {
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();
  const { touch } = useModified();
  const { cloudMode } = useConfig();
  const [isOpen, setIsOpen] = useState(false);
  const [createdWebsite, setCreatedWebsite] = useState<{ id: string } | null>(null);

  const handleSave = async (website: { id: string }) => {
    toast(t(messages.saved));
    touch('websites');
    onSave?.();

    if (cloudMode) {
      setCreatedWebsite(website);
    } else {
      setIsOpen(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);

    if (!open) {
      setCreatedWebsite(null);
    }
  };

  return (
    <>
      <Button
        onClick={() => handleOpenChange(true)}
        variant="primary"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <IconLabel icon={<Plus />} label={label || t(labels.addWebsite)} />
      </Button>
      <DialogButton
        title={createdWebsite ? t(labels.trackingCode) : label || t(labels.addWebsite)}
        width={createdWebsite ? '720px' : '400px'}
        isOpen={isOpen}
        onOpenChange={handleOpenChange}
      >
        {({ close }) =>
          createdWebsite ? (
            <TrackingCodeStep
              websiteId={createdWebsite.id}
              onClose={() => handleOpenChange(false)}
            />
          ) : (
            <WebsiteAddForm
              teamId={teamId}
              onSave={handleSave}
              onClose={close}
              closeOnSave={!cloudMode}
            />
          )
        }
      </DialogButton>
    </>
  );
}

function TrackingCodeStep({ websiteId, onClose }: { websiteId: string; onClose: () => void }) {
  const { t, labels } = useMessages();

  return (
    <Stack direction="column" gap={2}>
      <WebsiteTrackingCode websiteId={websiteId} showHeader={false} />
      <Stack justifyContent="flex-end">
        <Button onClick={onClose}>{t(labels.close)}</Button>
      </Stack>
    </Stack>
  );
}
