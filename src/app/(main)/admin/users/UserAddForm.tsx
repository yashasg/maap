import { Button, Field, Input, Modal } from '@grafana/ui';
import { Controller, useForm } from 'react-hook-form';
import { RoleField } from '@/app/(main)/RoleField';
import { PasswordInput } from '@/app/PasswordInput';
import { useMessages, useUpdateQuery } from '@/components/hooks';

type UserValues = { username: string; password: string; role: string };

export function UserAddForm({
  onSave,
  onClose,
}: {
  onSave: (data: UserValues) => void;
  onClose: () => void;
}) {
  const { mutate, error, isPending } = useUpdateQuery('/users');
  const { t, labels, messages, getErrorMessage } = useMessages();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<UserValues>();
  const required = t(labels.required);

  return (
    <form
      onSubmit={handleSubmit(data =>
        mutate(data, {
          onSuccess: () => {
            onSave(data);
            onClose();
          },
        }),
      )}
    >
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field
        label={t(labels.username)}
        invalid={!!errors.username}
        error={errors.username?.message}
      >
        <Input
          {...register('username', { required })}
          autoComplete="off"
          data-test="input-username"
        />
      </Field>
      <Field
        label={t(labels.password)}
        invalid={!!errors.password}
        error={errors.password?.message}
      >
        <PasswordInput
          {...register('password', {
            required,
            minLength: { value: 8, message: t(messages.minPasswordLength, { n: '8' }) },
          })}
          autoComplete="new-password"
          data-test="input-password"
        />
      </Field>
      <Controller
        name="role"
        control={control}
        rules={{ required }}
        render={({ field, fieldState }) => (
          <RoleField
            value={field.value}
            inputRef={field.ref}
            onChange={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      <Modal.ButtonRow>
        <Button variant="secondary" disabled={isPending} onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button type="submit" data-test="button-submit" disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Modal.ButtonRow>
    </form>
  );
}
