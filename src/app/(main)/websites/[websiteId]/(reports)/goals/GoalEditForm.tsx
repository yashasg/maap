import {
  Button,
  Column,
  Form,
  FormButtons,
  FormField,
  FormFieldArray,
  FormSubmitButton,
  Grid,
  Icon,
  Label,
  Loading,
  Row,
  Text,
  TextField,
} from '@umami/react-zen';
import { useGoalDefinitionQuery, useMessages, useMobile, useUpdateQuery } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { ActionSelect } from '@/components/input/ActionSelect';
import { LookupField } from '@/components/input/LookupField';
import { EventDataFilterRow } from '../funnels/EventDataFilterRow';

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
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const { data } = useGoalDefinitionQuery(websiteId, id);
  const { mutateAsync, error, isPending, touch } = useUpdateQuery(
    `/websites/${websiteId}/goals${id ? `/${id}` : ''}`,
  );

  const handleSubmit = async (formData: Record<string, any>) => {
    const { filters, ...parameters } = formData.parameters;
    const sanitizedFilters =
      parameters.type === 'event' && Array.isArray(filters)
        ? filters
            .filter(({ property }: { property?: string }) => property?.trim())
            .map((filter: { property: string; operator?: string; value?: string }) => ({
              property: filter.property.trim(),
              operator: filter.operator || 'eq',
              value: typeof filter.value === 'string' ? filter.value : '',
            }))
        : undefined;

    await mutateAsync(
      {
        name: formData.name,
        description: formData.description,
        parameters: {
          ...parameters,
          ...(sanitizedFilters?.length ? { filters: sanitizedFilters } : {}),
        },
      },
      {
        onSuccess: async () => {
          touch('websites:goals');
          onSave?.();
          onClose?.();
        },
      },
    );
  };

  if (id && !data) {
    return <Loading placement="absolute" />;
  }

  const defaultValues = {
    name: '',
    parameters: { type: 'path', value: '' },
  };

  return (
    <Form onSubmit={handleSubmit} error={error?.message} defaultValues={data || defaultValues}>
      {({ watch }) => {
        const type = watch('parameters.type');
        const eventName = watch('parameters.value');

        return (
          <>
            <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
              <TextField autoFocus />
            </FormField>
            <Column gap="1">
              <Label>{t(labels.action)}</Label>
              {isMobile ? (
                <Column gap style={{ minWidth: 0 }}>
                  <FormField name="parameters.type" rules={{ required: t(labels.required) }}>
                    <ActionSelect />
                  </FormField>
                  <FormField name="parameters.value" rules={{ required: t(labels.required) }}>
                    {({ field }) => {
                      return (
                        <LookupField
                          websiteId={websiteId}
                          type={type}
                          allowCustomValue
                          {...field}
                        />
                      );
                    }}
                  </FormField>
                </Column>
              ) : (
                <Grid columns="260px 1fr" gap>
                  <Column style={{ minWidth: 0 }}>
                    <FormField name="parameters.type" rules={{ required: t(labels.required) }}>
                      <ActionSelect />
                    </FormField>
                  </Column>
                  <Column style={{ minWidth: 0 }}>
                    <FormField name="parameters.value" rules={{ required: t(labels.required) }}>
                      {({ field }) => {
                        return (
                          <LookupField
                            websiteId={websiteId}
                            type={type}
                            allowCustomValue
                            {...field}
                          />
                        );
                      }}
                    </FormField>
                  </Column>
                </Grid>
              )}
            </Column>
            {type === 'event' && (
              <FormFieldArray name="parameters.filters">
                {({ fields, append, remove }) => (
                  <Grid gap>
                    {fields.map(
                      (
                        {
                          id: filterId,
                          property: initialProperty,
                        }: {
                          id: string;
                          property?: string;
                        },
                        filterIndex: number,
                      ) => (
                        <EventDataFilterRow
                          key={filterId}
                          namePrefix="parameters.filters"
                          filterIndex={filterIndex}
                          websiteId={websiteId}
                          eventName={eventName}
                          initialProperty={initialProperty}
                          onRemove={() => remove(filterIndex)}
                        />
                      ),
                    )}
                    {eventName && (
                      <Row>
                        <Button
                          variant="quiet"
                          onPress={() => append({ property: '', operator: 'eq', value: '' })}
                        >
                          <Icon size="sm">
                            <Plus />
                          </Icon>
                          <Text>{t(labels.filter)}</Text>
                        </Button>
                      </Row>
                    )}
                  </Grid>
                )}
              </FormFieldArray>
            )}

            <FormButtons>
              <Button onPress={onClose} isDisabled={isPending}>
                {t(labels.cancel)}
              </Button>
              <FormSubmitButton>{t(labels.save)}</FormSubmitButton>
            </FormButtons>
          </>
        );
      }}
    </Form>
  );
}
