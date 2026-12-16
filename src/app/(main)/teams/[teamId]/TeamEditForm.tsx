import { Button, Field, Input, Stack } from '@grafana/ui';
import { useForm } from 'react-hook-form';
import { CopyButton } from '@/components/common/CopyButton';
import { useMessages, useTeam, useUpdateQuery } from '@/components/hooks';
import { getRandomChars } from '@/lib/generate';

export function TeamEditForm({
  teamId,
  allowEdit,
  showAccessCode,
  onSave,
}: {
  teamId: string;
  allowEdit?: boolean;
  showAccessCode?: boolean;
  onSave?: () => void;
}) {
  const team = useTeam();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutate, error, isPending, touch, toast } = useUpdateQuery(`/teams/${teamId}`);
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    values: { id: team.id, name: team.name, accessCode: team.accessCode },
  });
  const submit = handleSubmit(data => {
    if (!allowEdit) return;
    mutate(data, {
      onSuccess: () => {
        toast(t(messages.saved));
        touch('teams');
        touch(`teams:${teamId}`);
        onSave?.();
      },
    });
  });
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.teamId)}>
        <Input
          {...register('id')}
          readOnly
          suffix={<CopyButton value={team.id} label={t(labels.copy)} />}
        />
      </Field>
      <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
        <Input {...register('name', { required: t(labels.required) })} readOnly={!allowEdit} />
      </Field>
      {showAccessCode && (
        <Field label={t(labels.accessCode)}>
          <Input
            {...register('accessCode')}
            readOnly
            suffix={
              <Stack gap={0}>
                <CopyButton value={watch('accessCode')} label={t(labels.copy)} />
                {allowEdit && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setValue('accessCode', `team_${getRandomChars(16)}`, { shouldDirty: true })
                    }
                  >
                    {t(labels.regenerate)}
                  </Button>
                )}
              </Stack>
            }
          />
        </Field>
      )}
      {allowEdit && (
        <Stack justifyContent="flex-end">
          <Button type="submit" disabled={isPending} aria-busy={isPending}>
            {t(labels.save)}
          </Button>
        </Stack>
      )}
    </form>
  );
}
