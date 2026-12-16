'use client';
import { Button, Dropdown, Menu, Stack, Text, useTheme2 } from '@grafana/ui';
import { format } from 'date-fns';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useMessages, useMobile, usePropertyFieldsQuery } from '@/components/hooks';
import type { PropertyDataSource } from '@/components/hooks/queries/usePropertyFieldsQuery';
import { Plus } from '@/components/icons';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import type { PropertyFilter } from '@/lib/types';
import { PropertyFilterRecord } from './PropertyFilterRecord';

const propertyNameStyle = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap' as const,
};

interface PropertyField {
  propertyName: string;
  dataType?: number;
}

function isPropertyField(value: unknown): value is PropertyField {
  return (
    typeof value === 'object' &&
    value !== null &&
    'propertyName' in value &&
    typeof value.propertyName === 'string' &&
    (!('dataType' in value) || value.dataType === undefined || typeof value.dataType === 'number')
  );
}

export function PropertyFilters({
  source,
  websiteId,
  eventName,
  fields: providedFields,
  value: valueProp,
  onChange,
}: {
  source: PropertyDataSource;
  websiteId: string;
  eventName?: string;
  fields?: Array<{ propertyName: string; dataType: number }>;
  value?: PropertyFilter[] | null;
  onChange: (filters: PropertyFilter[]) => void;
}) {
  // Segments saved before session property filters existed have no value for this field.
  const value = valueProp ?? [];
  const { t, labels, messages } = useMessages();
  const { isMobile } = useMobile();
  const theme = useTheme2();
  const {
    data: queriedFields,
    isLoading,
    isFetching,
    error,
    refetch,
  } = usePropertyFieldsQuery(source, websiteId, eventName, {
    enabled: !providedFields,
  });
  // A property can be stored under multiple data types. Collapse to the dominant
  // one: results are ordered by session count, so first-wins keeps the most common.
  const rawFields: unknown[] =
    providedFields ?? (Array.isArray(queriedFields) ? queriedFields : []);
  const seen = new Set<string>();
  const fields = rawFields.filter(isPropertyField).filter(field => {
    if (seen.has(field.propertyName)) return false;
    seen.add(field.propertyName);

    return true;
  });

  const handleAdd = (field: PropertyField) => {
    const { propertyName } = field;
    const dataType: number = field.dataType ?? DATA_TYPE.string;

    onChange([
      ...value,
      {
        propertyName,
        dataType,
        operator:
          dataType === DATA_TYPE.date
            ? OPERATORS.before
            : dataType === DATA_TYPE.array
              ? OPERATORS.contains
              : OPERATORS.equals,
        value:
          dataType === DATA_TYPE.boolean
            ? 'true'
            : dataType === DATA_TYPE.date
              ? format(new Date(), 'yyyy-MM-dd')
              : '',
      },
    ]);
  };

  if (!providedFields && error && !value.length) {
    return (
      <Stack role="status" gap={1} wrap alignItems="center">
        {t('appReportsNav.properties-error')}
        <Button variant="secondary" disabled={isFetching} onClick={() => refetch()}>
          {t('appReportsNav.retry')}
        </Button>
      </Stack>
    );
  }

  const addMenu = (
    <Menu ariaLabel={t(labels.properties)} size="sm">
      {fields.map(field => (
        <Menu.Item
          key={`${field.propertyName}:${field.dataType}`}
          label={field.propertyName}
          onClick={() => handleAdd(field)}
        />
      ))}
    </Menu>
  );

  return (
    <LoadingPanel
      data={fields}
      isLoading={!providedFields && isLoading}
      isFetching={!providedFields && isFetching}
      isEmpty={!fields.length && !value.length}
      height={isMobile ? undefined : '100%'}
      minHeight={isMobile ? '120px' : undefined}
      loadingPlacement={isMobile ? 'center' : 'absolute'}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : '180px minmax(0, 1fr)',
          gap: isMobile ? 16 : 24,
          minHeight: isMobile ? undefined : '100%',
          alignContent: 'start',
          overflow: 'hidden',
        }}
      >
        {isMobile ? (
          <div>
            <Dropdown overlay={addMenu} placement="bottom-start">
              <Button size="sm" variant="secondary" aria-label={t(labels.properties)}>
                <Plus size={16} />
              </Button>
            </Dropdown>
          </div>
        ) : (
          <aside
            style={{
              alignSelf: 'stretch',
              borderRight: `1px solid ${theme.colors.border.weak}`,
              paddingRight: 12,
            }}
          >
            <Stack direction="column" gap={0.5}>
              {fields.map(field => (
                <Button
                  key={`${field.propertyName}:${field.dataType}`}
                  variant="secondary"
                  fill="text"
                  fullWidth
                  style={{ justifyContent: 'flex-start', minWidth: 0 }}
                  onClick={() => handleAdd(field)}
                >
                  <span title={field.propertyName} style={propertyNameStyle}>
                    {field.propertyName}
                  </span>
                </Button>
              ))}
            </Stack>
          </aside>
        )}
        <div style={{ contain: 'layout', minWidth: 0, overflow: 'auto' }}>
          <Stack direction="column" gap={2}>
            {value.map((filter, index) => (
              <PropertyFilterRecord
                key={`${filter.propertyName}-${index}`}
                source={source}
                websiteId={websiteId}
                eventName={eventName}
                filter={filter}
                filters={value}
                onChange={nextFilter =>
                  onChange(value.map((item, i) => (i === index ? nextFilter : item)))
                }
                onRemove={() => onChange(value.filter((_, i) => i !== index))}
              />
            ))}
            {!value.length &&
              (isMobile ? (
                <Text color="secondary" textAlignment="center">
                  {t(messages.nothingSelected)}
                </Text>
              ) : (
                <Empty message={t(messages.nothingSelected)} />
              ))}
          </Stack>
        </div>
      </div>
    </LoadingPanel>
  );
}
