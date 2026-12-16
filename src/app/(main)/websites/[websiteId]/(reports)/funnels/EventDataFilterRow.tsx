import { Button, Combobox, Field } from '@grafana/ui';
import { endOfDay, subMonths } from 'date-fns';
import { useController } from 'react-hook-form';
import { ComboBox } from '@/components/common/ComboBox';
import { Empty } from '@/components/common/Empty';
import { useApi, useMessages, useMobile } from '@/components/hooks';
import { useDebounce } from '@/components/hooks/useDebounce';

export function getEventDataDateRange() {
  return {
    startAt: +subMonths(endOfDay(new Date()), 6),
    endAt: +endOfDay(new Date()),
  };
}

export interface EventDataFilterRowProps {
  stepIndex?: number;
  namePrefix?: string;
  filterIndex: number;
  websiteId: string;
  eventName: string;
  initialProperty?: string;
  onRemove: () => void;
}

export function EventDataFilterRow({
  stepIndex,
  namePrefix = `steps.${stepIndex}.filters`,
  filterIndex,
  websiteId,
  eventName,
  initialProperty,
  onRemove,
}: EventDataFilterRowProps) {
  const { get, useQuery } = useApi();
  const { t, labels, messages } = useMessages();
  const { isMobile } = useMobile();
  const prefix = `${namePrefix}.${filterIndex}`;
  const {
    field: property,
    fieldState: { error },
  } = useController({
    name: `${prefix}.property`,
    defaultValue: initialProperty ?? '',
    rules: { required: t(labels.required) },
  });
  const { field: operator } = useController({ name: `${prefix}.operator`, defaultValue: 'eq' });
  const { field: value } = useController({ name: `${prefix}.value`, defaultValue: '' });
  const propertyName = property.value;
  const searchValue = useDebounce(propertyName, 300);
  const { startAt, endAt } = getEventDataDateRange();

  const { data, isLoading } = useQuery<
    Array<{ eventName: string; propertyName: string; total: number }>
  >({
    queryKey: ['event-data:properties', { websiteId, eventName, searchValue, startAt, endAt }],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/properties`, {
        startAt,
        endAt,
        ...(eventName ? { event: eventName } : {}),
        ...(searchValue ? { propertyName: searchValue } : {}),
      }),
    enabled: !!websiteId,
  });

  const properties: string[] = Array.from(new Set<string>(data?.map(d => d.propertyName) ?? []));

  const { data: valueData, isLoading: valuesLoading } = useQuery<
    Array<{ value: string; total: number }>
  >({
    queryKey: ['event-data:values', { websiteId, eventName, propertyName, startAt, endAt }],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/values`, {
        startAt,
        endAt,
        event: eventName,
        propertyName,
      }),
    enabled: !!(websiteId && eventName && propertyName),
  });

  const values = valueData?.map(d => d.value) ?? [];
  const empty = (loading: boolean) =>
    loading ? (
      <progress aria-label={t(labels.loading)} />
    ) : (
      <Empty message={t(messages.noResultsFound)} />
    );

  return (
    <div
      style={{
        display: 'grid',
        gap: 12,
        alignItems: 'start',
        gridTemplateColumns: 'minmax(0,1fr) auto',
      }}
    >
      <div
        style={{
          display: 'grid',
          gap: 12,
          gridTemplateColumns: isMobile ? 'minmax(0,1fr)' : 'minmax(0,1fr) 10rem minmax(0,1fr)',
        }}
      >
        <Field noMargin invalid={!!error} error={error?.message}>
          <ComboBox
            aria-label="PropertySelect"
            items={properties}
            ref={property.ref}
            name={property.name}
            onBlur={property.onBlur}
            inputValue={propertyName}
            onInputValueChange={text => property.onChange(text)}
            renderEmptyState={() => empty(isLoading)}
          />
        </Field>
        <Combobox
          aria-label="Filter operator"
          inputRef={operator.ref}
          onBlur={operator.onBlur}
          value={operator.value}
          onChange={option => operator.onChange(option.value)}
          options={[
            { value: 'eq', label: t(labels.is) },
            { value: 'neq', label: t(labels.isNot) },
            { value: 'c', label: t(labels.contains) },
            { value: 'dnc', label: t(labels.doesNotContain) },
          ]}
        />
        <ComboBox
          aria-label="ValueSelect"
          ref={value.ref}
          name={value.name}
          onBlur={value.onBlur}
          items={values}
          inputValue={value.value}
          onInputValueChange={text => value.onChange(text)}
          renderEmptyState={() => empty(valuesLoading)}
        />
      </div>
      <Button aria-label="Remove filter" variant="secondary" icon="times" onClick={onRemove} />
    </div>
  );
}
