import { Button, Field, Modal } from '@grafana/ui';
import { useForm } from 'react-hook-form';
import { PasswordInput } from '@/app/PasswordInput';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { setClientAuthToken } from '@/lib/client';

export function PasswordEditForm({
  onSave,
  onClose,
  required = false,
}: {
  onSave: () => void;
  onClose?: () => void;
  required?: boolean;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutate, error, isPending } = useUpdateQuery('/me/password');
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }>();
  const rules = {
    required: t(labels.required),
    minLength: { value: 8, message: t(messages.minPasswordLength, { n: '8' }) },
  };
  const submit = handleSubmit(data =>
    mutate(data, {
      onSuccess: ({ token }) => {
        // Older servers don't issue a replacement token.
        if (token) setClientAuthToken(token);
        onSave();
        onClose?.();
      },
    }),
  );
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field
        label={t(labels.currentPassword)}
        invalid={!!errors.currentPassword}
        error={errors.currentPassword?.message}
      >
        <PasswordInput
          {...register('currentPassword', { required: rules.required })}
          autoComplete="current-password"
        />
      </Field>
      <Field
        label={t(labels.newPassword)}
        invalid={!!errors.newPassword}
        error={errors.newPassword?.message}
      >
        <PasswordInput {...register('newPassword', rules)} autoComplete="new-password" />
      </Field>
      <Field
        label={t(labels.confirmPassword)}
        invalid={!!errors.confirmPassword}
        error={errors.confirmPassword?.message}
      >
        <PasswordInput
          {...register('confirmPassword', {
            ...rules,
            validate: (value, values) =>
              value === values.newPassword || t(messages.noMatchPassword),
          })}
          autoComplete="new-password"
        />
      </Field>
      <Modal.ButtonRow>
        {!required && (
          <Button variant="secondary" onClick={onClose}>
            {t(labels.cancel)}
          </Button>
        )}
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Modal.ButtonRow>
    </form>
  );
}
