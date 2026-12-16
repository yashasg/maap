import { Button, Field, Input, Stack, Text } from '@grafana/ui';
import {
  Controller,
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
  useWatch,
} from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import {
  useApi,
  useFunnelDefinitionQuery,
  useMessages,
  useMobile,
  useUpdateQuery,
} from '@/components/hooks';
import { ActionSelect } from '@/components/input/ActionSelect';
import { LookupField } from '@/components/input/LookupField';
import type { EventFilterSpec } from '@/lib/types';
import { EventDataFilterRow, getEventDataDateRange } from './EventDataFilterRow';

const FUNNEL_STEPS_MAX = 8;
interface Step {
  type: string;
  value: string;
  filters: EventFilterSpec[];
}
interface FunnelValues {
  name: string;
  window: number;
  steps: Step[];
}

function StepRow({
  index,
  websiteId,
  onRemove,
}: {
  index: number;
  websiteId: string;
  onRemove: () => void;
}) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const { get, useQuery } = useApi();
  const { control } = useFormContext<FunnelValues>();
  const type = useWatch({ control, name: `steps.${index}.type` });
  const eventName = useWatch({ control, name: `steps.${index}.value` });
  const { fields, append, remove } = useFieldArray({ control, name: `steps.${index}.filters` });
  const { startAt, endAt } = getEventDataDateRange();
  const { data: eventProperties } = useQuery<Array<{ propertyName: string }>>({
    queryKey: ['event-data:properties', { websiteId, eventName, searchValue: '', startAt, endAt }],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/properties`, {
        startAt,
        endAt,
        ...(eventName ? { event: eventName } : {}),
      }),
    enabled: !!websiteId && !!eventName,
  });
  return (
    <Stack direction="column" gap={1.5}>
      <Stack alignItems="start" gap={1.5}>
        <div
          style={{
            display: 'grid',
            gap: 12,
            flex: 1,
            minWidth: 0,
            gridTemplateColumns: isMobile ? '1fr' : '260px minmax(0,1fr)',
          }}
        >
          <Controller
            control={control}
            name={`steps.${index}.type`}
            rules={{ required: t(labels.required) }}
            render={({ field }) => (
              <ActionSelect {...field} aria-label={`${t(labels.action)} ${index + 1}`} />
            )}
          />
          <Controller
            control={control}
            name={`steps.${index}.value`}
            rules={{ required: t(labels.required) }}
            render={({ field, fieldState }) => (
              <Field noMargin invalid={fieldState.invalid} error={fieldState.error?.message}>
                <LookupField {...field} websiteId={websiteId} type={type} allowCustomValue />
              </Field>
            )}
          />
        </div>
        <Button
          variant="secondary"
          icon="times"
          aria-label={`Remove step ${index + 1}`}
          onClick={onRemove}
        />
      </Stack>
      {type === 'event' && (
        <>
          {fields.map((filter, filterIndex) => (
            <EventDataFilterRow
              key={filter.id}
              websiteId={websiteId}
              eventName={eventName}
              stepIndex={index}
              filterIndex={filterIndex}
              initialProperty={filter.property}
              onRemove={() => remove(filterIndex)}
            />
          ))}
          {!!eventProperties?.length && (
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
    </Stack>
  );
}

export function FunnelEditForm({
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
  const { data, error: loadError } = useFunnelDefinitionQuery(websiteId, id);
  const { mutate, error, isPending, touch } = useUpdateQuery(
    `/websites/${websiteId}/funnels${id ? `/${id}` : ''}`,
  );
  const form = useForm<FunnelValues>({
    values: {
      name: data?.name || '',
      window: data?.parameters?.window || 60,
      steps: (data?.parameters?.steps || [{ type: 'path', value: '' }]).map((step: Step) => ({
        ...step,
        filters: step.filters || [],
      })),
    },
  });
  const {
    control,
    handleSubmit,
    register,
    formState: { errors },
  } = form;
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'steps',
    rules: { validate: steps => steps.length > 1 || 'At least two steps are required' },
  });
  const submit = handleSubmit(({ name, ...parameters }) =>
    mutate(
      { name, description: data?.description, parameters },
      {
        onSuccess: () => {
          touch('websites:funnels');
          onSave?.();
          onClose?.();
        },
      },
    ),
  );
  if (id && loadError) return <div role="alert">{getErrorMessage(loadError)}</div>;
  if (id && !data) return <PageLoading />;
  return (
    <FormProvider {...form}>
      <form onSubmit={submit}>
        {error && <div role="alert">{getErrorMessage(error)}</div>}
        <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
          <Input autoFocus {...register('name', { required: t(labels.required) })} />
        </Field>
        <Field label={t(labels.window)} invalid={!!errors.window} error={errors.window?.message}>
          <Input
            inputMode="numeric"
            {...register('window', {
              required: t(labels.required),
              pattern: { value: /^[1-9][0-9]*$/, message: t(labels.invalidValue) },
            })}
          />
        </Field>
        <Stack direction="column" gap={1.5}>
          <Text weight="medium">{t(labels.steps)}</Text>
          {fields.map((step, index) => (
            <StepRow
              key={step.id}
              websiteId={websiteId}
              index={index}
              onRemove={() => remove(index)}
            />
          ))}
          {errors.steps?.root && <div role="alert">{errors.steps.root.message}</div>}
          <Stack>
            <Button
              icon="plus"
              variant="secondary"
              disabled={fields.length >= FUNNEL_STEPS_MAX || isPending}
              onClick={() => append({ type: 'path', value: '', filters: [] })}
            >
              {t(labels.add)}
            </Button>
          </Stack>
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
