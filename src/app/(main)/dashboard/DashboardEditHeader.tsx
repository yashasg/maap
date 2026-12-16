import { Button, Stack } from '@grafana/ui';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';

export function DashboardEditHeader() {
  const { saveBoard, isPending } = useBoard();
  const { t, labels } = useMessages();
  const { router, renderUrl } = useNavigation();

  const handleSave = async () => {
    await saveBoard();
    router.push(renderUrl('/dashboard', false));
  };

  return (
    <PageHeader title={t(labels.dashboard)}>
      <Stack gap={1.5}>
        <Button
          variant="secondary"
          fill="text"
          onClick={() => router.push(renderUrl('/dashboard', false))}
        >
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleSave} disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Stack>
    </PageHeader>
  );
}
