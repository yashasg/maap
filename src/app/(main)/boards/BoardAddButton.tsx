import { clientComponent } from '@/app/clientComponent';
import { useMessages, useNavigation } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import type { Board } from '@/lib/types';

const BoardEditForm = clientComponent(
  async () => (await import('./BoardEditForm')).BoardEditForm,
  <progress aria-label="Loading" />,
);

export function BoardAddButton() {
  const { t, labels } = useMessages();
  const { teamId, router, renderUrl } = useNavigation();

  const handleSave = (board: Board) => {
    router.push(renderUrl(`/boards/${board.id}/design`, false));
  };

  return (
    <DialogButton icon={<Plus />} label={t(labels.addBoard)} variant="primary" width="600px">
      {({ close }) => <BoardEditForm teamId={teamId} onSave={handleSave} onClose={close} />}
    </DialogButton>
  );
}
