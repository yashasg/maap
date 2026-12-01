import {
  Button,
  Column,
  FormField,
  Grid,
  Icon,
  ListItem,
  Loading,
  Select,
  useDebounce,
} from '@umami/react-zen';
import { endOfDay, subMonths } from 'date-fns';
import { useState } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { Empty } from '@/components/common/Empty';
import { useApi, useMessages, useMobile } from '@/components/hooks';
import { X } from '@/components/icons';

export function getEventDataDateRange() {
  return {
    startAt: +subMonths(endOfDay(new Date()), 6),
    endAt: +endOfDay(new Date()),
  };
}

function PropertySelect({
  websiteId,
  eventName,
  value,
  onChange,
  onPropertyChange,
}: {
  websiteId: string;
  eventName?: string;
  value?: string;
  onChange?: (value: string) => void;
  onPropertyChange?: (value: string) => void;
}) {
  const { get, useQuery } = useApi();
  const { t, messages } = useMessages();
  const [search, setSearch] = useState(value ?? '');
  const searchValue = useDebounce(search, 300);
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

  return (
    <ComboBox
      aria-label="PropertySelect"
      items={properties}
      inputValue={value}
      onInputValueChange={v => {
        setSearch(v);
        onChange?.(v);
        onPropertyChange?.(v);
      }}
      renderEmptyState={() =>
        isLoading ? (
          <Loading placement="center" icon="dots" />
        ) : (
          <Empty message={t(messages.noResultsFound)} />
        )
      }
    >
      {properties.map(p => (
        <ListItem key={p} id={p}>
          {p}
        </ListItem>
      ))}
    </ComboBox>
  );
}

function ValueSelect({
  websiteId,
  eventName,
  propertyName,
  value,
  onChange,
}: {
  websiteId: string;
  eventName?: string;
  propertyName?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const { get, useQuery } = useApi();
  const { t, messages } = useMessages();
  const { startAt, endAt } = getEventDataDateRange();

  const { data, isLoading } = useQuery<Array<{ value: string; total: number }>>({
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

  const values: string[] = data?.map(d => d.value) ?? [];

  return (
    <ComboBox
      aria-label="ValueSelect"
      items={values}
      inputValue={value}
      onInputValueChange={v => {
        onChange?.(v);
      }}
      renderEmptyState={() =>
        isLoading ? (
          <Loading placement="center" icon="dots" />
        ) : (
          <Empty message={t(messages.noResultsFound)} />
        )
      }
    >
      {values.map(v => (
        <ListItem key={v} id={v}>
          {v}
        </ListItem>
      ))}
    </ComboBox>
  );
}

function OperatorSelect({
  value = 'eq',
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
}) {
  const { t, labels } = useMessages();
  return (
    <Select aria-label="Filter operator" value={value} onChange={v => onChange?.(v as string)}>
      <ListItem id="eq">{t(labels.is)}</ListItem>
      <ListItem id="neq">{t(labels.isNot)}</ListItem>
      <ListItem id="c">{t(labels.contains)}</ListItem>
      <ListItem id="dnc">{t(labels.doesNotContain)}</ListItem>
    </Select>
  );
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
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const [propertyName, setPropertyName] = useState(initialProperty ?? '');

  if (isMobile) {
    return (
      <Grid columns="1fr auto" gap alignItems="start">
        <Column gap>
          <FormField
            name={`${namePrefix}.${filterIndex}.property`}
            rules={{ required: t(labels.required) }}
          >
            <PropertySelect
              websiteId={websiteId}
              eventName={eventName}
              onPropertyChange={v => setPropertyName(v)}
            />
          </FormField>
          <FormField name={`${namePrefix}.${filterIndex}.operator`}>
            <OperatorSelect />
          </FormField>
          <FormField name={`${namePrefix}.${filterIndex}.value`}>
            <ValueSelect websiteId={websiteId} eventName={eventName} propertyName={propertyName} />
          </FormField>
        </Column>
        <Button aria-label="Remove filter" onPress={onRemove}>
          <Icon size="sm">
            <X />
          </Icon>
        </Button>
      </Grid>
    );
  }

  return (
    <Grid columns="1fr auto 1fr auto" gap>
      <Column style={{ minWidth: 0 }}>
        <FormField
          name={`${namePrefix}.${filterIndex}.property`}
          rules={{ required: t(labels.required) }}
        >
          <PropertySelect
            websiteId={websiteId}
            eventName={eventName}
            onPropertyChange={v => setPropertyName(v)}
          />
        </FormField>
      </Column>
      <Column style={{ minWidth: 0 }}>
        <FormField name={`${namePrefix}.${filterIndex}.operator`}>
          <OperatorSelect />
        </FormField>
      </Column>
      <Column style={{ minWidth: 0, overflow: 'hidden' }}>
        <FormField name={`${namePrefix}.${filterIndex}.value`}>
          <ValueSelect websiteId={websiteId} eventName={eventName} propertyName={propertyName} />
        </FormField>
      </Column>
      <Button aria-label="Remove filter" onPress={onRemove}>
        <Icon size="sm">
          <X />
        </Icon>
      </Button>
    </Grid>
  );
}
