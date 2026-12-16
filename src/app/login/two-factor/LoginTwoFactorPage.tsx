'use client';
import { Button, Field, Input, Stack, Text } from '@grafana/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { OtpInput } from '@/components/common/OtpInput';
import { useMessages, useTwoFactorVerifyMutation } from '@/components/hooks';
import Logo from '@/components/svg/Logo';
import { setClientAuthToken } from '@/lib/client';
import { consumeReturnUrl } from '@/lib/return-url';
import { setUser } from '@/store/app';

export function LoginTwoFactorPage() {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const router = useRouter();
  const { mutateAsync, isPending } = useTwoFactorVerifyMutation();
  const partialTokenRef = useRef<string | null>(null);
  const [useBackup, setUseBackup] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [lockUntil, setLockUntil] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Redirect to the login page when no token
  useEffect(() => {
    const token = sessionStorage.getItem('umami.partial-token');
    if (!token) {
      router.replace('/login');
      return;
    }
    sessionStorage.removeItem('umami.partial-token');
    partialTokenRef.current = token;
  }, [router]);

  // Keep the locked state until the time is up
  useEffect(() => {
    if (!lockUntil) return;
    const interval = setInterval(() => {
      if (new Date() >= lockUntil) {
        setLockUntil(null);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [lockUntil]);

  const submitVerification = async (token?: string, backupCode?: string) => {
    const partialToken = partialTokenRef.current;
    if (!partialToken) {
      router.replace('/login');
      return;
    }

    setError(null);

    try {
      const data = await mutateAsync({ partialToken, token, backupCode });
      setClientAuthToken(data.token);
      setUser(data.user);
      router.push(consumeReturnUrl() ?? '/');
    } catch (err: any) {
      if (err.lockedUntil) {
        setLockUntil(new Date(err.lockedUntil));
      }
      setOtpValue('');
      setError(getErrorMessage(err));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending || lockUntil || (!useBackup && (otpValue.length !== 6 || error))) return;
    const backupCode = new FormData(event.currentTarget).get('backupCode');
    return submitVerification(
      useBackup ? undefined : otpValue,
      typeof backupCode === 'string' ? backupCode : undefined,
    );
  };

  const lockMessage = lockUntil
    ? t(messages.twoFactorLockedMessage, {
        time: lockUntil.toLocaleTimeString(),
      })
    : null;

  return (
    <Stack direction="column" alignItems="center" gap={3}>
      <Logo aria-hidden />
      <Text element="h1" variant="h2">
        maap
      </Text>
      <div style={{ display: 'grid', gap: 16, width: 'min(360px, 92vw)' }}>
        <Text element="h2" variant="h3">
          {t(labels.twoFactorLogin)}
        </Text>
        <Text>{t(messages.twoFactorLoginDescription)}</Text>

        {!!lockUntil && lockMessage && <p role="alert">{lockMessage}</p>}

        <form onSubmit={handleSubmit}>
          {error && <p role="alert">{error}</p>}
          {!useBackup ? (
            <fieldset style={{ marginBottom: 16 }}>
              <legend>{t(labels.twoFactorEnterCode)}</legend>
              <OtpInput
                value={otpValue}
                onChange={val => {
                  setOtpValue(val);
                  if (error) setError(null);
                }}
                onComplete={val => submitVerification(val)}
                disabled={!!lockUntil}
                readOnly={isPending}
                autoFocus
              />
            </fieldset>
          ) : (
            <Field label={t(labels.twoFactorBackupCode)}>
              <Input
                name="backupCode"
                autoComplete="off"
                autoFocus
                disabled={!!lockUntil}
                readOnly={isPending}
              />
            </Field>
          )}

          <Button
            type="submit"
            fullWidth
            aria-busy={isPending}
            disabled={
              !!lockUntil || isPending || (!useBackup && (otpValue.length !== 6 || !!error))
            }
          >
            {t(labels.twoFactorVerify)}
          </Button>
        </form>

        <Button fill="text" onClick={() => setUseBackup(v => !v)}>
          {useBackup ? t(labels.twoFactorLogin) : t(labels.twoFactorUseBackup)}
        </Button>
      </div>
    </Stack>
  );
}
