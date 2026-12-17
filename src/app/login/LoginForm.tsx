import { Button, Field, Input, Stack, Text } from '@grafana/ui';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import styles from '@/app/CredentialInput.module.css';
import { PasswordInput } from '@/app/PasswordInput';
import { useUpdateQuery } from '@/components/hooks/queries/useUpdateQuery';
import { useMessages } from '@/components/hooks/useMessages';
import Logo from '@/components/svg/Logo';
import { setClientAuthToken } from '@/lib/client';
import { consumeReturnUrl } from '@/lib/return-url';
import { setUser } from '@/store/app';

export function LoginForm() {
  const { t, labels, getErrorMessage } = useMessages();
  const router = useRouter();
  const { mutate, error, isPending } = useUpdateQuery('/auth/login');
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ username: string; password: string }>();

  const login = (data: { username: string; password: string }) => {
    mutate(data, {
      onSuccess: response => {
        if (response.requiresTwoFactor) {
          sessionStorage.setItem('umami.partial-token', response.partialToken);
          router.push('/login/two-factor');
          return;
        }
        setClientAuthToken(response.token);
        setUser(response.user);
        router.push(consumeReturnUrl() ?? '/');
      },
    });
  };

  return (
    <Stack direction="column" alignItems="center" gap={3}>
      <Logo aria-hidden />
      <Text element="h1" variant="h2">
        maap
      </Text>
      <form onSubmit={handleSubmit(login)} style={{ width: 'min(300px, 92vw)' }}>
        {error && <p role="alert">{getErrorMessage(error)}</p>}
        <Field
          label={t(labels.username)}
          data-test="input-username"
          invalid={!!errors.username}
          error={errors.username?.message}
        >
          <Input
            {...register('username', { required: t(labels.required) })}
            className={styles.field}
            autoComplete="username"
            autoFocus
          />
        </Field>
        <Field
          label={t(labels.password)}
          data-test="input-password"
          invalid={!!errors.password}
          error={errors.password?.message}
        >
          <PasswordInput
            {...register('password', { required: t(labels.required) })}
            autoComplete="current-password"
          />
        </Field>
        <Button
          type="submit"
          className={styles.submit}
          fullWidth
          data-test="button-submit"
          disabled={isPending}
          aria-busy={isPending}
        >
          {t(labels.login)}
        </Button>
      </form>
    </Stack>
  );
}
