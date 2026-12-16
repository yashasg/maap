import { Modal } from '@grafana/ui';
import { WebsiteExpandedView } from '@/app/(main)/websites/[websiteId]/WebsiteExpandedView';
import { useMessages, useNavigation } from '@/components/hooks';
import styles from './ExpandedViewModal.module.css';

export function ExpandedViewModal({
  websiteId,
  excludedIds,
}: {
  websiteId: string;
  excludedIds?: string[];
}) {
  const {
    router,
    query: { view },
    updateParams,
  } = useNavigation();
  const { t, labels } = useMessages();
  if (!view) return null;

  return (
    <Modal
      isOpen
      title={t(labels.more)}
      className={styles.dialog}
      onDismiss={() => router.push(updateParams({ view: undefined }))}
    >
      <WebsiteExpandedView websiteId={websiteId} excludedIds={excludedIds} />
    </Modal>
  );
}
