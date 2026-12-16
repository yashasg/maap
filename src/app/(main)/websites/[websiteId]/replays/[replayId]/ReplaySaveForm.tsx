'use client';
import { Button, Field, Input, Stack } from '@grafana/ui';
import { useForm } from 'react-hook-form';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { touch } from '@/components/hooks/useModified';

export function ReplaySaveForm({
  websiteId,
  replayId,
  onSave,
  onClose,
}: {
  websiteId: string;
  replayId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const { mutate, error, isPending } = useUpdateQuery(
    `/websites/${websiteId}/replays/saved/${replayId}`,
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ defaultValues: { name: '' } });
  const submit = handleSubmit(formData => {
    mutate(
      { isSaved: true, name: formData.name },
      {
        onSuccess: () => {
          touch('replays');
          onSave?.();
          onClose?.();
        },
      },
    );
  });
  return (
    <form onSubmit={submit}>
      {error && <div role="alert">{getErrorMessage(error)}</div>}
      <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
        <Input autoFocus {...register('name', { required: t(labels.required) })} />
      </Field>
      <Stack justifyContent="flex-end" gap={1.5}>
        <Button variant="secondary" disabled={isPending} onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button type="submit" data-test="button-submit" disabled={isPending}>
          {t(labels.save)}
        </Button>
      </Stack>
    </form>
  );
}
