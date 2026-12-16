'use client';
import { Combobox, Field, Stack, useTheme2 } from '@grafana/ui';
import { useMemo, useState } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { useEventDataPropertiesQuery, useMessages } from '@/components/hooks';
import { PropertyChart } from '@/components/property-data/PropertyChart';
import { PropertyDateChart } from '@/components/property-data/PropertyDateChart';
import { PropertyFilterBar } from '@/components/property-data/PropertyFilterBar';
import { PropertyFilterButton } from '@/components/property-data/PropertyFilterButton';
import { PropertyNumericChart } from '@/components/property-data/PropertyNumericChart';
import { DATA_TYPE } from '@/lib/constants';
import type { PropertyFilter } from '@/lib/types';
import { EventDataPivotTable } from '../event-data/EventDataPivotTable';

export function EventProperties({ websiteId }: { websiteId: string }) {
  const theme = useTheme2();
  const [eventName, setEventName] = useState('');
  const [propertyName, setPropertyName] = useState('');
  const [propertyFilters, setPropertyFilters] = useState<PropertyFilter[]>([]);
  const { t, labels } = useMessages();

  const { data, isLoading, isFetching, error } = useEventDataPropertiesQuery(websiteId);

  const eventNames = useMemo<string[]>(() => {
    if (!data) return [];
    return [...new Set<string>(data.map((e: { eventName: string }) => e.eventName))];
  }, [data]);

  const properties = useMemo(() => {
    if (!data || !eventName) return [];

    const seen = new Set<string>();

    return data
      .filter((field: { eventName: string }) => field.eventName === eventName)
      .filter((field: { propertyName: string; dataType: number }) => {
        if (seen.has(field.propertyName)) return false;
        seen.add(field.propertyName);

        return true;
      });
  }, [data, eventName]);

  const selectedProperty = useMemo(() => {
    return properties.find(
      (field: { propertyName: string; dataType: number }) => field.propertyName === propertyName,
    );
  }, [properties, propertyName]);

  const handleEventChange = (value: string) => {
    const nextProperties = new Set<string>(
      data
        ?.filter((field: { eventName: string }) => field.eventName === value)
        .map((field: { propertyName: string }) => field.propertyName) ?? [],
    );

    setEventName(value);
    setPropertyName(nextProperties.has(propertyName) ? propertyName : '');
    setPropertyFilters([]);
  };

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      minHeight="300px"
    >
      <Stack direction="column" gap={3} minWidth="0">
        {data && (
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            gap={1.5}
            alignItems={{ xs: 'stretch', md: 'end' }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))',
                gap: 12,
                flex: 1,
                minWidth: 0,
              }}
            >
              <Stack direction="column" gap={0.5} minWidth="0">
                <Field label={t(labels.event)} noMargin>
                  <Combobox
                    value={eventName || null}
                    options={eventNames.map(value => ({ value, label: value }))}
                    placeholder={t(labels.selectEvent)}
                    onChange={({ value }) => handleEventChange(value)}
                  />
                </Field>
              </Stack>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <ComboBox
                  label={t(labels.property)}
                  items={properties.map(field => field.propertyName)}
                  inputValue={propertyName}
                  onInputValueChange={setPropertyName}
                  disabled={!eventName}
                />
              </div>
            </div>
            {eventName && (
              <PropertyFilterButton
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                filters={propertyFilters}
                onApply={setPropertyFilters}
              />
            )}
          </Stack>
        )}
        {eventName && <PropertyFilterBar filters={propertyFilters} onChange={setPropertyFilters} />}
        {eventName && propertyName && (
          <div
            key={`${eventName}:${propertyName}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              paddingBottom: 24,
              borderBottom: `1px solid ${theme.colors.border.weak}`,
            }}
          >
            {(selectedProperty?.dataType === DATA_TYPE.string ||
              selectedProperty?.dataType === DATA_TYPE.boolean) && (
              <PropertyChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
                propertyFilters={propertyFilters}
              />
            )}
            {selectedProperty?.dataType === DATA_TYPE.number && (
              <PropertyNumericChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
                propertyFilters={propertyFilters}
              />
            )}
            {selectedProperty?.dataType === DATA_TYPE.date && (
              <PropertyDateChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
                propertyFilters={propertyFilters}
              />
            )}
            {selectedProperty?.dataType === DATA_TYPE.array && (
              <PropertyChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
                propertyFilters={propertyFilters}
                seriesType="array"
              />
            )}
          </div>
        )}
        {eventName && (
          <Panel minWidth="0" width="100%">
            <EventDataPivotTable
              websiteId={websiteId}
              eventName={eventName}
              eventFilters={propertyFilters}
            />
          </Panel>
        )}
      </Stack>
    </LoadingPanel>
  );
}
