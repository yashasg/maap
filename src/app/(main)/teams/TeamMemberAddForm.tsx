import { Button, Field, Modal } from '@grafana/ui';
import { Controller, useForm } from 'react-hook-form';
import { RoleField } from '@/app/(main)/RoleField';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { UserSelect } from '@/components/input/UserSelect';

export function TeamMemberAddForm({
  teamId,
  onSave,
  onClose,
}: {
  teamId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const { mutate, error, isPending } = useUpdateQuery(`/teams/${teamId}/users`);
  const { control, handleSubmit } = useForm<{ userId: string; role: string }>();
  const required = t(labels.required);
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
        control={control}
        name="userId"
        rules={{ required }}
        render={({ field, fieldState }) => (
          <Field
            label={t(labels.username)}
            htmlFor="member-user"
            invalid={fieldState.invalid}
            error={fieldState.error?.message}
          >
            <UserSelect
              {...field}
              teamId={teamId}
              id="member-user"
              aria-label={t(labels.username)}
              aria-invalid={fieldState.invalid}
            />
          </Field>
        )}
      />
      <Controller
        control={control}
        name="role"
        rules={{ required }}
        render={({ field, fieldState }) => (
          <RoleField
            team
            inputRef={field.ref}
            value={field.value}
            onChange={field.onChange}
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
