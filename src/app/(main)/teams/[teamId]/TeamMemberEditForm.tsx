import { Button, Modal } from '@grafana/ui';
import { Controller, useForm } from 'react-hook-form';
import { RoleField } from '@/app/(main)/RoleField';
import { useMessages, useUpdateQuery } from '@/components/hooks';

export function TeamMemberEditForm({
  teamId,
  userId,
  role,
  onSave,
  onClose,
}: {
  teamId: string;
  userId: string;
  role: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { mutate, error, isPending } = useUpdateQuery(`/teams/${teamId}/users/${userId}`);
  const { t, labels, getErrorMessage } = useMessages();
  const { control, handleSubmit } = useForm({ defaultValues: { role } });
  const submit = handleSubmit(data =>
    mutate(data, {
      onSuccess: () => {
        onSave?.();
        onClose?.();
      },
    }),
  );
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Controller
        name="role"
        control={control}
        rules={{ required: t(labels.required) }}
        render={({ field, fieldState }) => (
          <RoleField
            team
            value={field.value}
            onChange={field.onChange}
            inputRef={field.ref}
            error={fieldState.error?.message}
          />
        )}
      />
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
