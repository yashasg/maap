'use client';
import { Modal } from '@grafana/ui';
import { clientComponent } from '@/app/clientComponent';
import { useMessages, useNavigation } from '@/components/hooks';
import { useApp } from '@/store/app';
import styles from './SessionModal.module.css';

const SessionProfile = clientComponent(
  async () => (await import('./SessionProfile')).SessionProfile,
);

export interface SessionModalProps {
  websiteId: string;
  className?: string;
}

export function SessionModal({ websiteId, className }: SessionModalProps) {
  const {
    router,
    pathname,
    query: { session },
    updateParams,
  } = useNavigation();
  const { t, labels } = useMessages();
  const isSharePage = pathname.includes('/share/');
  const shareParameters = useApp((state: any) => state.share?.parameters);
  // Session detail is only served to shares that include the Sessions section.
  const hasSectionParameters = Object.entries(shareParameters ?? {}).some(
    ([key, value]) => key !== 'allowFilter' && typeof value === 'boolean',
  );
  const canViewSession = !hasSectionParameters || shareParameters?.sessions === true;
  if (!session || !canViewSession) return null;
  const close = () => {
    router.replace(updateParams({ session: undefined }), { scroll: false });
  };

  return (
    <Modal
      title={t(labels.session)}
      className={[styles.modal, className].filter(Boolean).join(' ')}
      isOpen
      onDismiss={close}
    >
      <SessionProfile
        websiteId={websiteId}
        sessionId={session}
        showReplays={!isSharePage}
        onClose={close}
      />
    </Modal>
  );
}
