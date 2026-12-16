'use client';
import { Modal } from '@grafana/ui';
import { useEffect, useState } from 'react';
import { ReplayPlayback } from '@/app/(main)/websites/[websiteId]/replays/[replayId]/ReplayPlayback';
import { useMessages, useNavigation } from '@/components/hooks';
import { buildPath } from '@/lib/url';
import type { ReplaySource } from '@/store/replays';
import styles from './ReplayModal.module.css';

export interface ReplayModalProps {
  websiteId: string;
  replayId?: string;
  replaySource?: ReplaySource;
  className?: string;
}

export function ReplayModal({ websiteId, replayId, replaySource, className }: ReplayModalProps) {
  const { t, labels } = useMessages();
  const {
    router,
    query: { replay },
    searchParams,
    updateParams,
  } = useNavigation();
  const activeReplayId = replayId || replay;
  const [replayOrientation, setReplayOrientation] = useState<'portrait' | 'landscape' | null>(null);

  useEffect(() => {
    if (activeReplayId) {
      setReplayOrientation(null);
    }
  }, [activeReplayId]);

  const modalClassName = [
    styles.modal,
    replayOrientation === 'portrait' ? styles.portrait : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (!activeReplayId) return null;
  const close = () => {
    if (replayId) {
      const query = Object.fromEntries(searchParams.entries());
      delete query.replay;

      router.push(buildPath(`/websites/${websiteId}/replays`, query));
    } else {
      router.push(updateParams({ replay: undefined }));
    }
  };

  return (
    <Modal title={t(labels.replay)} className={modalClassName} isOpen onDismiss={close}>
      <ReplayPlayback
        websiteId={websiteId}
        replayId={activeReplayId}
        replaySource={replaySource}
        onReplayStateChange={setReplayOrientation}
      />
    </Modal>
  );
}
