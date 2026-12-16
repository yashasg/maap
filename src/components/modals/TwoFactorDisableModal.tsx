'use client';
import { Button, Field, Input, Spinner, Stack } from '@grafana/ui';
import { type FormEvent, useState } from 'react';
import { OtpInput } from '@/components/common/OtpInput';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { TwoFactorDialog } from './TwoFactorDialog';

interface TwoFactorDisableModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function TwoFactorDisableModal({ onClose, onSuccess }: TwoFactorDisableModalProps) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const [password, setPassword] = useState('');
  const [otpValue, setOtpValue] = useState('');
  const { mutate: disable, error, isPending, reset } = useUpdateQuery('/2fa/disable');
  const disabled = isPending || otpValue.length !== 6 || !!error;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!disabled) disable({ password, token: otpValue }, { onSuccess });
  };

  const resetError = () => {
    if (error) reset();
  };

  const errorMessage = getErrorMessage(error);

  return (
    <TwoFactorDialog
      title={t(labels.twoFactorDisableTitle)}
      onCancel={isPending ? undefined : onClose}
    >
      <Stack direction="column" gap={2}>
        <p>{t(messages.twoFactorDisableDescription)}</p>
        <form onSubmit={handleSubmit}>
          <Stack direction="column" gap={2}>
            <Field label={t(labels.password)} htmlFor="password">
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={event => {
                  setPassword(event.currentTarget.value);
                  resetError();
                }}
              />
            </Field>
            <Stack direction="column" gap={1}>
              <strong>{t(labels.twoFactorEnterCode)}</strong>
              <OtpInput
                value={otpValue}
                onChange={value => {
                  setOtpValue(value);
                  resetError();
                }}
                disabled={isPending}
              />
            </Stack>
            {errorMessage && <p role="alert">{errorMessage}</p>}
            <Stack justifyContent="flex-end">
              <Button type="button" variant="secondary" onClick={onClose} disabled={isPending}>
                {t(labels.cancel)}
              </Button>
              <Button type="submit" variant="destructive" disabled={disabled} aria-busy={isPending}>
                {isPending && <Spinner inline size="sm" />}
                {t(labels.twoFactorDisable)}
              </Button>
            </Stack>
          </Stack>
        </form>
      </Stack>
    </TwoFactorDialog>
  );
}
