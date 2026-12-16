'use client';
import { Modal } from '@grafana/ui';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMessages } from '@/components/hooks';
import { buildPath } from '@/lib/url';
import styles from './SessionModal.module.css';
import { SessionProfile } from './SessionProfile';

export function SessionProfileModal({
  websiteId,
  sessionId,
}: {
  websiteId: string;
  sessionId: string;
}) {
  const router = useRouter();
  const { t, labels } = useMessages();
  const searchParams = useSearchParams();

  const closeModal = () => {
    const query = Object.fromEntries(searchParams.entries());
    delete query.session;

    router.replace(buildPath(`/websites/${websiteId}/sessions`, query), { scroll: false });
  };

  return (
    <Modal className={styles.modal} isOpen title={t(labels.session)} onDismiss={closeModal}>
      <SessionProfile websiteId={websiteId} sessionId={sessionId} onClose={closeModal} />
    </Modal>
  );
}
