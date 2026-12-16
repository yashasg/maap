import { Button, Checkbox, Field, Input, Stack } from '@grafana/ui';
import { Controller, useForm } from 'react-hook-form';
import { useMessages, useModified, useUpdateQuery } from '@/components/hooks';
import { type ThemeMode, ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export function BoardShareCreateForm({
  boardId,
  onSave,
  onCancel,
}: {
  boardId: string;
  onSave?: () => void;
  onCancel?: () => void;
}) {
  const { touch } = useModified();
  const { t, labels, getErrorMessage } = useMessages();
  const { mutate, error, isPending } = useUpdateQuery(`/boards/${boardId}/shares`);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<{ name: string; allowFilter: boolean; theme: ThemeMode }>({
    defaultValues: { name: '', allowFilter: true, theme: 'system' },
  });
  const submit = handleSubmit(({ name, allowFilter, theme }) =>
    mutate(
      {
        name,
        parameters: { allowFilter, theme: theme === 'system' ? undefined : theme },
      },
      {
        onSuccess: () => {
          touch('shares');
          onSave?.();
        },
      },
    ),
  );
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
        <Input
          {...register('name', { required: t(labels.required) })}
          autoComplete="off"
          autoFocus
        />
      </Field>
      <Stack direction="column" gap={2}>
        <Controller
          name="allowFilter"
          control={control}
          render={({ field }) => (
            <Checkbox
              value={field.value}
              label={t(labels.filters)}
              onChange={event => field.onChange(event.currentTarget.checked)}
            />
          )}
        />
        <fieldset>
          <legend>{t(labels.theme)}</legend>
          <Controller
            name="theme"
            control={control}
            render={({ field }) => (
              <ThemeModeSelector value={field.value} includeSystem onChange={field.onChange} />
            )}
          />
        </fieldset>
        <Stack justifyContent="flex-end" gap={1.5}>
          {onCancel && (
            <Button variant="secondary" disabled={isPending} onClick={onCancel}>
              {t(labels.cancel)}
            </Button>
          )}
          <Button type="submit" disabled={isPending} aria-busy={isPending}>
            {t(labels.add)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
