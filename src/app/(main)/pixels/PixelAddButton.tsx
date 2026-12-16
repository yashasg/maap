import { clientComponent } from '@/app/clientComponent';
import { useMessages } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';

const PixelEditForm = clientComponent(
  async () => (await import('./PixelEditForm')).PixelEditForm,
  <progress aria-label="Loading" />,
);

export function PixelAddButton({ teamId }: { teamId?: string }) {
  const { t, labels } = useMessages();

  return (
    <DialogButton icon={<Plus />} label={t(labels.addPixel)} variant="primary" width="600px">
      {({ close }) => <PixelEditForm teamId={teamId} onClose={close} />}
    </DialogButton>
  );
}
