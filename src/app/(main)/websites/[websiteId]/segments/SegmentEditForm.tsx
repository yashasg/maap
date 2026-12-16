import { Button, Field, Input, Stack, Text } from '@grafana/ui';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import { useMessages, useUpdateQuery, useWebsiteSegmentQuery } from '@/components/hooks';
import { FieldFilters } from '@/components/input/FieldFilters';
import { PropertyFilters } from '@/components/property-data/PropertyFilters';
import type { SessionPropertyFilter } from '@/lib/types';

export function SegmentEditForm({
  segmentId,
  websiteId,
  filters = [],
  sessionPropertyFilters = [],
  showFilters = true,
  onSave,
  onClose,
}: {
  segmentId?: string;
  websiteId: string;
  filters?: any[];
  sessionPropertyFilters?: SessionPropertyFilter[];
  showFilters?: boolean;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const {
    data,
    error: loadError,
    isPlaceholderData,
  } = useWebsiteSegmentQuery(websiteId, segmentId);
  const { t, labels, messages, getErrorMessage } = useMessages();
  const [currentMatch, setCurrentMatch] = useState<string>('all');

  useEffect(() => {
    setCurrentMatch((data?.parameters as any)?.match || 'all');
  }, [data]);

  const { mutate, error, isPending, touch, toast } = useUpdateQuery(
    `/websites/${websiteId}/segments${segmentId ? `/${segmentId}` : ''}`,
    {
      type: 'segment',
    },
  );

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<{
    name: string;
    parameters: { filters: typeof filters; sessionPropertyFilters: SessionPropertyFilter[] };
  }>({
    values: segmentId ? data : undefined,
    defaultValues: { name: '', parameters: { filters, sessionPropertyFilters } },
  });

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
          touch('segments');
          onSave?.();
          onClose?.();
        },
      },
    );
  });
  if (segmentId && loadError) return <div role="alert">{getErrorMessage(loadError)}</div>;
  if (segmentId && (!data || isPlaceholderData)) return <PageLoading />;
  return (
    <form onSubmit={submit}>
      <Stack direction="column" gap={2}>
        {error && <div role="alert">{getErrorMessage(error)}</div>}
        <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
          <Input autoFocus={!segmentId} {...register('name', { required: t(labels.required) })} />
        </Field>
        {showFilters && (
          <>
            <Text weight="bold">{t(labels.filters)}</Text>
            <Controller
              name="parameters.filters"
              control={control}
              render={({ field }) => (
                <FieldFilters
                  websiteId={websiteId}
                  value={field.value}
                  onChange={field.onChange}
                  match={currentMatch}
                  onMatchChange={setCurrentMatch}
                />
              )}
            />

            <Text weight="bold">{t(labels.sessionData)}</Text>
            <Controller
              name="parameters.sessionPropertyFilters"
              control={control}
              render={({ field }) => (
                <PropertyFilters
                  source="session"
                  websiteId={websiteId}
                  value={field.value ?? []}
                  onChange={field.onChange}
                />
              )}
            />
          </>
        )}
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
