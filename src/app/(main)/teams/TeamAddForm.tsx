import { Button, Field, Input, Modal } from '@grafana/ui';
import { Controller, useForm } from 'react-hook-form';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { UserSelect } from '@/components/input/UserSelect';

export function TeamAddForm({
  onSave,
  onClose,
  isAdmin,
}: {
  onSave: () => void;
  onClose: () => void;
  isAdmin: boolean;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const { mutate, error, isPending } = useUpdateQuery('/teams');
  const { register, control, handleSubmit } = useForm<{ name: string; ownerId?: string }>();
  const submit = handleSubmit(data =>
    mutate(data, {
      onSuccess: () => {
        onSave();
        onClose();
      },
    }),
  );
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.name)}>
        <Input {...register('name')} autoComplete="off" />
      </Field>
      {isAdmin && (
        <Controller
          control={control}
          name="ownerId"
          render={({ field }) => (
            <Field label={t(labels.teamOwner)} htmlFor="team-owner">
              <UserSelect {...field} id="team-owner" aria-label={t(labels.teamOwner)} />
            </Field>
          )}
        />
      )}
      <Modal.ButtonRow>
        <Button variant="secondary" disabled={isPending} onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Modal.ButtonRow>
    </form>
  );
}
