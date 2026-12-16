'use client';
import { Button, Checkbox, Stack } from '@grafana/ui';
import { useState } from 'react';
import { useMessages } from '@/components/hooks';
import { TwoFactorDialog } from './TwoFactorDialog';
import styles from './TwoFactorSuccessModal.module.css';

interface TwoFactorSuccessModalProps {
  backupCodes: string[];
  onClose: () => void;
}

export function TwoFactorSuccessModal({ backupCodes, onClose }: TwoFactorSuccessModalProps) {
  const { t, labels, messages } = useMessages();
  const [saved, setSaved] = useState(false);

  const handleDownload = () => {
    const content = [
      t(labels.twoFactorBackupFileTitle),
      t(messages.twoFactorBackupCodesOnce),
      '',
      ...backupCodes,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'umami-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <TwoFactorDialog title={t(labels.twoFactorSuccessTitle)}>
      <Stack direction="column" gap={2.5}>
        <p>{t(messages.twoFactorEnabledDescription)}</p>

        <Stack direction="column">
          <strong>{t(labels.twoFactorSaveBackupCodes)}</strong>
          <p>{t(messages.twoFactorBackupDescription)}</p>

          <div className={styles.codesGrid}>
            {backupCodes.map((code, i) => (
              <code key={i} className={styles.code}>
                {code}
              </code>
            ))}
          </div>

          <div>
            <Button variant="secondary" onClick={handleDownload}>
              {t(labels.twoFactorDownloadCodes)}
            </Button>
          </div>
        </Stack>

        <Checkbox
          label={t(labels.twoFactorSavedCodes)}
          checked={saved}
          onChange={e => setSaved(e.currentTarget.checked)}
        />

        <Stack justifyContent="flex-end">
          <Button onClick={onClose} disabled={!saved}>
            {t(labels.close)}
          </Button>
        </Stack>
      </Stack>
    </TwoFactorDialog>
  );
}
