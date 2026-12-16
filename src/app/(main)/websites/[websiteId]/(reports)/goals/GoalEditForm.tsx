import { Button, Field, Input, Stack, Text } from '@grafana/ui';
import { Controller, FormProvider, useFieldArray, useForm } from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import { useGoalDefinitionQuery, useMessages, useMobile, useUpdateQuery } from '@/components/hooks';
import { ActionSelect } from '@/components/input/ActionSelect';
import { LookupField } from '@/components/input/LookupField';
import type { EventFilterSpec } from '@/lib/types';
import { EventDataFilterRow } from '../funnels/EventDataFilterRow';

interface GoalValues {
  name: string;
  parameters: { type: string; value: string; filters: EventFilterSpec[] };
}

export function GoalEditForm({
  id,
  websiteId,
  onSave,
  onClose,
}: {
  id?: string;
  websiteId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const { isMobile } = useMobile();
  const { data, error: loadError } = useGoalDefinitionQuery(websiteId, id);
  const { mutate, error, isPending, touch } = useUpdateQuery(
    `/websites/${websiteId}/goals${id ? `/${id}` : ''}`,
  );
  const form = useForm<GoalValues>({
    values: data ? { name: data.name, parameters: data.parameters } : undefined,
    defaultValues: { name: '', parameters: { type: 'path', value: '', filters: [] } },
  });
  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = form;
  const { fields, append, remove } = useFieldArray({ name: 'parameters.filters', control });
  const type = watch('parameters.type');
  const eventName = watch('parameters.value');
  const submit = handleSubmit(({ name, parameters: { filters, ...parameters } }) => {
    const sanitized =
      parameters.type === 'event'
        ? filters
            ?.filter(filter => filter.property?.trim())
            .map(filter => ({
              property: filter.property.trim(),
              operator: filter.operator || 'eq',
              value: typeof filter.value === 'string' ? filter.value : '',
            }))
        : undefined;
    mutate(
      {
        name,
        description: data?.description,
        parameters: { ...parameters, ...(sanitized?.length ? { filters: sanitized } : {}) },
      },
      {
        onSuccess: () => {
          touch('websites:goals');
          onSave?.();
          onClose?.();
        },
      },
    );
  });
  if (id && loadError) return <div role="alert">{getErrorMessage(loadError)}</div>;
  if (id && !data) return <PageLoading />;
  return (
    <FormProvider {...form}>
      <form onSubmit={submit}>
        {error && <div role="alert">{getErrorMessage(error)}</div>}
        <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
          <Input autoFocus {...register('name', { required: t(labels.required) })} />
        </Field>
        <Stack direction="column" gap={1.5}>
          <Text weight="medium">{t(labels.action)}</Text>
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: isMobile ? '1fr' : '260px minmax(0,1fr)',
            }}
          >
            <Controller
              control={control}
              name="parameters.type"
              rules={{ required: t(labels.required) }}
              render={({ field }) => <ActionSelect {...field} aria-label={t(labels.action)} />}
            />
            <Controller
              control={control}
              name="parameters.value"
              rules={{ required: t(labels.required) }}
              render={({ field, fieldState }) => (
                <Field noMargin invalid={fieldState.invalid} error={fieldState.error?.message}>
                  <LookupField {...field} websiteId={websiteId} type={type} allowCustomValue />
                </Field>
              )}
            />
          </div>
          {type === 'event' && (
            <>
              {fields.map((filter, index) => (
                <EventDataFilterRow
                  key={filter.id}
                  websiteId={websiteId}
                  eventName={eventName}
                  namePrefix="parameters.filters"
                  filterIndex={index}
                  initialProperty={filter.property}
                  onRemove={() => remove(index)}
                />
              ))}
              {eventName && (
                <Stack>
                  <Button
                    variant="secondary"
                    fill="text"
                    icon="plus"
                    onClick={() => append({ property: '', operator: 'eq', value: '' })}
                  >
                    {t(labels.filter)}
                  </Button>
                </Stack>
              )}
            </>
          )}
          <Stack justifyContent="flex-end">
            <Button variant="secondary" disabled={isPending} onClick={onClose}>
              {t(labels.cancel)}
            </Button>
            <Button type="submit" disabled={isPending}>
              {t(labels.save)}
            </Button>
          </Stack>
        </Stack>
      </form>
    </FormProvider>
  );
}
