import { Button, Field, Input, Modal } from '@grafana/ui';
import { useForm } from 'react-hook-form';
import { useMessages, useUpdateQuery } from '@/components/hooks';

export function TeamJoinForm({ onSave, onClose }: { onSave: () => void; onClose: () => void }) {
  const { t, labels, getErrorMessage } = useMessages();
  const { mutate, error, isPending, touch } = useUpdateQuery('/teams/join');
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ accessCode: string }>();
  const submit = handleSubmit(data =>
    mutate(data, {
      onSuccess: () => {
        touch('teams:members');
        onSave();
        onClose();
      },
    }),
  );
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field
        label={t(labels.accessCode)}
        invalid={!!errors.accessCode}
        error={errors.accessCode?.message}
      >
        <Input {...register('accessCode', { required: t(labels.required) })} autoComplete="off" />
      </Field>
      <Modal.ButtonRow>
        <Button variant="secondary" disabled={isPending} onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {t(labels.join)}
        </Button>
      </Modal.ButtonRow>
    </form>
  );
}
