import { Button, Stack } from '@grafana/ui';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';

export function BoardDesignHeader() {
  const { board, saveBoard, isPending } = useBoard();
  const { t, labels } = useMessages();
  const { router, renderUrl } = useNavigation();
  const title = board?.name || t(labels.untitled);

  const handleSave = async () => {
    await saveBoard();
    if (board.id) {
      router.push(renderUrl(`/boards/${board.id}`));
    }
  };

  const handleCancel = () => {
    if (board.id) {
      router.push(renderUrl(`/boards/${board.id}`));
    } else {
      router.push(renderUrl('/boards'));
    }
  };

  return (
    <PageHeader title={title}>
      <Stack gap={1.5}>
        <Button variant="secondary" fill="text" onClick={handleCancel}>
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleSave} disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Stack>
    </PageHeader>
  );
}
