import { Button, Field, Grid, Input, Stack, Text } from '@grafana/ui';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import { useMessages, useUpdateQuery, useWebsiteCohortQuery } from '@/components/hooks';
import { ActionSelect } from '@/components/input/ActionSelect';
import { DateFilter } from '@/components/input/DateFilter';
import { FieldFilters } from '@/components/input/FieldFilters';
import { LookupField } from '@/components/input/LookupField';

export function CohortEditForm({
  cohortId,
  websiteId,
  filters = [],
  onSave,
  onClose,
}: {
  cohortId?: string;
  websiteId: string;
  filters?: any[];
  showFilters?: boolean;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { data, error: loadError, isPlaceholderData } = useWebsiteCohortQuery(websiteId, cohortId);
  const { t, labels, messages, getErrorMessage } = useMessages();
  const [currentMatch, setCurrentMatch] = useState<string>('all');

  useEffect(() => {
    setCurrentMatch((data?.parameters as any)?.match || 'all');
  }, [data]);

  const { mutate, error, isPending, touch, toast } = useUpdateQuery(
    `/websites/${websiteId}/segments${cohortId ? `/${cohortId}` : ''}`,
    {
      type: 'cohort',
    },
  );

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<{
    name: string;
    parameters: {
      filters: typeof filters;
      action: { type: string; value: string };
      dateRange: string;
    };
  }>({
    values: cohortId ? data : undefined,
    defaultValues: {
      name: '',
      parameters: { filters, dateRange: '30day', action: { type: 'path', value: '' } },
    },
  });
  const type = watch('parameters.action.type');
  const submit = handleSubmit(formData => {
    mutate(
      {
        ...formData,
        parameters: {
          ...formData.parameters,
          match: currentMatch !== 'all' ? currentMatch : undefined,
        },
      },
      {
        onSuccess: async () => {
          toast(t(messages.saved));
          touch('cohorts');
          onSave?.();
          onClose?.();
        },
      },
    );
  });
  if (cohortId && loadError) return <div role="alert">{getErrorMessage(loadError)}</div>;
  if (cohortId && (!data || isPlaceholderData)) return <PageLoading />;
  return (
    <form onSubmit={submit}>
      <Stack direction="column" gap={2}>
        {error && <div role="alert">{getErrorMessage(error)}</div>}
        <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
          <Input autoFocus {...register('name', { required: t(labels.required) })} />
        </Field>

        <Text weight="medium">{t(labels.action)}</Text>
        <Grid columns={{ xs: 1, md: 2 }} gap={1.5}>
          <Controller
            control={control}
            name="parameters.action.type"
            rules={{ required: t(labels.required) }}
            render={({ field }) => <ActionSelect {...field} aria-label={t(labels.action)} />}
          />
          <Controller
            control={control}
            name="parameters.action.value"
            rules={{ required: t(labels.required) }}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid} error={fieldState.error?.message} noMargin>
                <LookupField websiteId={websiteId} type={type} {...field} />
              </Field>
            )}
          />
        </Grid>
        <Field label={t(labels.dateRange)} style={{ maxWidth: 260 }} noMargin>
          <Controller
            name="parameters.dateRange"
            control={control}
            rules={{ required: t(labels.required) }}
            render={({ field }) => (
              <DateFilter {...field} aria-label={t(labels.dateRange)} placement="bottom start" />
            )}
          />
        </Field>

        <Text weight="bold">{t(labels.filters)}</Text>
        <Controller
          name="parameters.filters"
          control={control}
          render={({ field }) => (
            <FieldFilters
              websiteId={websiteId}
              value={field.value}
              onChange={field.onChange}
              exclude={['path', 'event']}
              match={currentMatch}
              onMatchChange={setCurrentMatch}
            />
          )}
        />

        <Stack justifyContent="flex-end" gap={1.5}>
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            {t(labels.cancel)}
          </Button>
          <Button type="submit" data-test="button-submit" disabled={isPending}>
            {t(labels.save)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
