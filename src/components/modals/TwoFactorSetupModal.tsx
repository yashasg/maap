'use client';
import { Button, Stack } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import { LucideCopy } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { OtpInput } from '@/components/common/OtpInput';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { TwoFactorDialog } from './TwoFactorDialog';
import styles from './TwoFactorSetupModal.module.css';
import { TwoFactorSuccessModal } from './TwoFactorSuccessModal';

function Step({
  tag,
  title,
  details,
  children,
}: {
  tag: string;
  title: string;
  details: string;
  children: ReactNode;
}) {
  return (
    <Stack direction="column" gap={1.5}>
      <strong>
        {tag} {title}
      </strong>
      <p>{details}</p>
      {children}
    </Stack>
  );
}

interface TwoFactorSetupModalProps {
  required: boolean;
  onClose?: () => void;
}

export function TwoFactorSetupModal({ required, onClose }: TwoFactorSetupModalProps) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [manualKey, setManualKey] = useState<string | null>(null);
  const [otpValue, setOtpValue] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);

  const queryClient = useQueryClient();
  const { mutate: initiate } = useUpdateQuery('/2fa/setup/initiate');
  const { mutateAsync: confirm, isPending: isConfirming } = useUpdateQuery('/2fa/setup/confirm');
  const { mutate: cancel } = useUpdateQuery('/2fa/setup/cancel');

  useEffect(() => {
    initiate(
      {},
      {
        onSuccess: (data: any) => {
          setQrCodeDataUrl(data.qrCodeDataUrl);
          setManualKey(data.manualKey);
        },
        onError: (err: any) => setError(getErrorMessage(err) || t(messages.error)),
      },
    );
  }, []);

  const handleConfirm = async (value?: string) => {
    const token = value ?? otpValue;
    if (token.length !== 6) return;
    setError(null);
    try {
      const data: any = await confirm({ token });
      setBackupCodes(data.backupCodes);
    } catch (err: any) {
      setOtpValue('');
      setError(getErrorMessage(err) || t(messages.error));
    }
  };

  const handleCancel = async () => {
    cancel({});
    onClose?.();
  };

  const handleCopy = () => {
    if (manualKey) {
      navigator.clipboard.writeText(manualKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (backupCodes) {
    return (
      <TwoFactorSuccessModal
        backupCodes={backupCodes}
        onClose={() => {
          queryClient.invalidateQueries({ queryKey: ['2fa-status'] });
          onClose?.();
        }}
      />
    );
  }

  return (
    <TwoFactorDialog
      title={t(labels.twoFactorSetupTitle)}
      onCancel={required || isConfirming ? undefined : handleCancel}
    >
      <Stack direction="column" gap={3}>
        <p>
          {required && `${t(messages.twoFactorSetupRequiredDescription)} `}
          {t(messages.twoFactorSetupDescription)}
        </p>

        {/* Step 1 - Scan QR Code */}
        <Step
          tag={t(labels.twoFactorStep1)}
          title={t(labels.twoFactorScanQr)}
          details={t(messages.twoFactorStep1Description)}
        >
          <Stack alignItems="center" gap={2} wrap>
            {qrCodeDataUrl && (
              <img src={qrCodeDataUrl} alt="QR code" className={styles.qrCodeImage} />
            )}
            <div className={styles.manual}>
              <strong>{t(labels.twoFactorCantScan)}</strong>
              <span>{t(labels.twoFactorManualEntry)}</span>
              <code>{manualKey}</code>
              <div>
                <Button variant="secondary" onClick={handleCopy} disabled={!manualKey}>
                  <LucideCopy size={16} />
                  {copied ? t(labels.twoFactorCodeCopied) : t(labels.twoFactorCopyCode)}
                </Button>
              </div>
            </div>
          </Stack>
        </Step>

        {/* Step 2 - Enter Verification Code */}
        <Step
          tag={t(labels.twoFactorStep2)}
          title={t(labels.twoFactorGetCode)}
          details={t(messages.twoFactorStep2Description)}
        >
          <strong>{t(labels.twoFactorEnterCode)}</strong>
          <OtpInput
            value={otpValue}
            onChange={val => {
              setOtpValue(val);
              if (error) setError(null);
            }}
            onComplete={handleConfirm}
            readOnly={isConfirming}
          />
        </Step>

        {error && (
          <div role="alert" style={{ color: 'var(--zen-status-error)' }}>
            {error}
          </div>
        )}

        <Stack justifyContent="flex-end" wrap>
          {!required && (
            <Button variant="secondary" onClick={handleCancel} disabled={isConfirming}>
              {t(labels.cancel)}
            </Button>
          )}
          <Button
            variant="primary"
            onClick={() => handleConfirm()}
            disabled={otpValue.length !== 6 || isConfirming || !!error}
          >
            {t(labels.confirm)}
          </Button>
        </Stack>
      </Stack>
    </TwoFactorDialog>
  );
}
