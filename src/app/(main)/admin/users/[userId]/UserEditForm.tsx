import { Button, Field, Input, Stack } from '@grafana/ui';
import { Controller, useForm } from 'react-hook-form';
import { RoleField } from '@/app/(main)/RoleField';
import { PasswordInput } from '@/app/PasswordInput';
import { useLoginQuery, useMessages, useUpdateQuery, useUser } from '@/components/hooks';

export function UserEditForm({ userId, onSave }: { userId: string; onSave?: () => void }) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const user = useUser();
  const { user: login } = useLoginQuery();
  const canChangeRole = user.id !== login.id;
  const { mutate, error, isPending, toast, touch } = useUpdateQuery(`/users/${userId}`);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<{ username: string; password: string; role?: string }>({
    values: { username: user.username, password: '', role: user.role },
  });
  const submit = handleSubmit(({ username, password, role }) => {
    mutate(
      { username, ...(password && { password }), ...(canChangeRole && { role }) },
      {
        onSuccess: () => {
          toast(t(messages.saved));
          touch('users');
          touch(`user:${user.id}`);
          onSave?.();
        },
      },
    );
  });
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.username)}>
        <Input {...register('username')} data-test="input-username" />
      </Field>
      <Field
        label={t(labels.password)}
        invalid={!!errors.password}
        error={errors.password?.message}
      >
        <PasswordInput
          {...register('password', {
            minLength: { value: 8, message: t(messages.minPasswordLength, { n: '8' }) },
          })}
          autoComplete="new-password"
          data-test="input-password"
        />
      </Field>
      {canChangeRole && (
        <Controller
          name="role"
          control={control}
          rules={{ required: t(labels.required) }}
          render={({ field, fieldState }) => (
            <RoleField
              value={field.value}
              inputRef={field.ref}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
      )}
      <Stack justifyContent="flex-end">
        <Button type="submit" data-test="button-submit" disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Stack>
    </form>
  );
}
