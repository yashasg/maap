import { clientComponent } from '@/app/clientComponent';
import { useMessages } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';

const LinkEditForm = clientComponent(
  async () => (await import('./LinkEditForm')).LinkEditForm,
  <progress aria-label="Loading" />,
);

export function LinkAddButton({ teamId }: { teamId?: string }) {
  const { t, labels } = useMessages();

  return (
    <DialogButton icon={<Plus />} label={t(labels.addLink)} variant="primary" width="600px">
      {({ close }) => <LinkEditForm teamId={teamId} onClose={close} />}
    </DialogButton>
  );
}
