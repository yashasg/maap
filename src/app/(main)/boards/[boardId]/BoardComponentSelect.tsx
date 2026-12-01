import {
  Button,
  Column,
  Icon,
  ListItem,
  Loading,
  Row,
  Select,
  Text,
  TextField,
  useDebounce,
} from '@umami/react-zen';
import { useEffect, useMemo, useState } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { Empty } from '@/components/common/Empty';
import {
  useApi,
  useDateParameters,
  useFilterParameters,
  useMessages,
  useMobile,
} from '@/components/hooks';
import { useModified } from '@/components/hooks/useModified';
import { Plus, X } from '@/components/icons';
import { LinkSelect } from '@/components/input/LinkSelect';
import { PixelSelect } from '@/components/input/PixelSelect';
import { WebsiteSelect } from '@/components/input/WebsiteSelect';
import {
  BOARD_ENTITY_TYPES,
  type BoardEntityType,
  type BoardType,
  getComponentEntity,
  isBoardComponentSupported,
  isOpenBoardType,
} from '@/lib/boards';
import type { BoardComponentConfig, EventFilterSpec } from '@/lib/types';
import {
  type ComponentDefinition,
  type ConfigField,
  getComponentDefinitions,
} from '../boardComponentRegistry';
import widgetStyles from '../widgets/BoardTelemetryWidgets.module.css';
import { sanitizeEventFilters } from '../widgets/eventFilters';
import { BoardComponentRenderer } from './BoardComponentRenderer';

const COMPONENT_GROUP_ORDER: string[] = [
  'Traffic',
  'Events',
  'App Reports',
  'Behavior',
  'Realtime',
  'Growth',
  'Revenue',
  'Content',
];

export function BoardComponentSelect({
  teamId,
  boardType,
  boardEntityType,
  boardEntityId,
  initialConfig,
  onSelect,
  onClose,
}: {
  teamId?: string;
  boardType: BoardType;
  boardEntityType?: BoardEntityType;
  boardEntityId?: string;
  initialConfig?: BoardComponentConfig;
  onSelect: (config: BoardComponentConfig) => void;
  onClose: () => void;
}) {
  const { t, labels, messages } = useMessages();
  const { isMobile } = useMobile();
  const { get, useQuery } = useApi();
  const initialEntity = getComponentEntity(initialConfig);
  const [selectedDef, setSelectedDef] = useState<ComponentDefinition | null>(null);
  const [configValues, setConfigValues] = useState<Record<string, any>>({});
  const [selectedEntityType, setSelectedEntityType] = useState<BoardEntityType>(
    initialEntity.entityType || boardEntityType || BOARD_ENTITY_TYPES.website,
  );
  const [selectedEntityId, setSelectedEntityId] = useState(initialEntity.entityId || boardEntityId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const allDefinitions = useMemo(() => getComponentDefinitions(), []);
  const activeEntityType = isOpenBoardType(boardType) ? selectedEntityType : boardEntityType;
  const isSelectedDefSupported = selectedDef
    ? isBoardComponentSupported(selectedDef.type, activeEntityType)
    : false;

  const getDefaultConfigValues = (
    def: ComponentDefinition,
    config?: BoardComponentConfig,
    entityType?: BoardEntityType,
  ) => {
    const defaults: Record<string, any> = {};

    for (const field of def.configFields ?? []) {
      defaults[field.name] = field.defaultValue;
    }

    if (def.defaultProps) {
      Object.assign(defaults, def.defaultProps);
    }

    for (const field of def.configFields ?? []) {
      if (field.type !== 'select') {
        continue;
      }

      const options = (entityType && field.optionsByEntityType?.[entityType]) ?? field.options;
      const currentValue = defaults[field.name];

      if (
        options?.length &&
        !options.some(option => String(option.value) === String(currentValue))
      ) {
        defaults[field.name] = options[0].value;
      }
    }

    if (config?.props) {
      Object.assign(defaults, config.props);
    }

    return defaults;
  };

  useEffect(() => {
    if (!initialConfig) {
      return;
    }

    const definition = allDefinitions.find(def => def.type === initialConfig.type);

    if (!definition) {
      return;
    }

    setSelectedDef(definition);
    const entityType = initialEntity.entityType || boardEntityType || BOARD_ENTITY_TYPES.website;
    setConfigValues(getDefaultConfigValues(definition, initialConfig, entityType));
    setSelectedEntityType(entityType);
    setSelectedEntityId(initialEntity.entityId || boardEntityId);
    setTitle(initialConfig.title ?? definition.name);
    setDescription(initialConfig.description || '');
  }, [
    initialConfig,
    allDefinitions,
    boardEntityId,
    boardEntityType,
    initialEntity.entityId,
    initialEntity.entityType,
  ]);

  const handleSelectComponent = (def: ComponentDefinition) => {
    setSelectedDef(def);
    setConfigValues(getDefaultConfigValues(def, undefined, activeEntityType));
    setTitle(def.name);
    setDescription('');
  };

  const handleConfigChange = (name: string, value: any) => {
    setConfigValues(prev => ({ ...prev, [name]: value }));
  };

  const needsWebsite = selectedDef?.requiresWebsite !== false;
  const isOpenType = isOpenBoardType(boardType);
  const hasSelectedEntity = isOpenType ? !!selectedEntityId : !!boardEntityId;
  const resolvedEntityType = needsWebsite
    ? isOpenType
      ? selectedEntityType
      : boardEntityType
    : undefined;
  const resolvedEntityId = needsWebsite
    ? isOpenType
      ? selectedEntityId
      : boardEntityId
    : undefined;
  const reportFields = selectedDef?.configFields?.filter(
    field => field.type === 'report' && field.reportType,
  );
  const { modified: funnelsModified } = useModified('websites:funnels');
  const { modified: goalsModified } = useModified('websites:goals');
  const { data: reportOptionsData, isLoading: isLoadingReportOptions } = useQuery({
    queryKey: [
      'board-component-report-options',
      funnelsModified,
      goalsModified,
      {
        websiteId: resolvedEntityId,
        reportTypes: reportFields?.map(field => field.reportType).join(','),
      },
    ],
    queryFn: async () => {
      const types = [...new Set(reportFields?.map(field => field.reportType).filter(Boolean))];

      const entries = await Promise.all(
        types.map(async type => {
          const response = await get(`/websites/${resolvedEntityId}/${type}s`, {
            pageSize: 1000,
          });

          return [type, response.data] as const;
        }),
      );

      return Object.fromEntries(entries);
    },
    enabled: !!resolvedEntityId && !!reportFields?.length,
  });
  const reportOptionsByType = reportOptionsData ?? {};
  const hasRequiredConfig = selectedDef
    ? (selectedDef.configFields ?? []).every(field => {
        if (field.when?.(configValues) === false) {
          return true;
        }

        if (!field.required) {
          return true;
        }

        const value = configValues[field.name];
        if (typeof value === 'string') {
          return value.trim() !== '';
        }
        return value !== undefined && value !== null;
      })
    : false;

  const handleEntityTypeChange = (value: string) => {
    setSelectedEntityType(value as BoardEntityType);
    setSelectedEntityId(undefined);
    setSelectedDef(null);
    setConfigValues({});
    setTitle('');
    setDescription('');
  };

  const handleAdd = () => {
    if (!selectedDef || !isSelectedDefSupported || (needsWebsite && !resolvedEntityId)) return;

    const props: Record<string, any> = {};

    if (selectedDef.defaultProps) {
      Object.assign(props, selectedDef.defaultProps);
    }

    Object.assign(props, configValues);

    for (const field of selectedDef.configFields ?? []) {
      if (field.when?.(configValues) === false) {
        delete props[field.name];
        continue;
      }

      if (field.type === 'number' && props[field.name] != null && props[field.name] !== '') {
        props[field.name] = Number(props[field.name]);
      } else if (field.type === 'eventFilters' && Array.isArray(props[field.name])) {
        const sanitized = sanitizeEventFilters(props[field.name] as EventFilterSpec[]);
        if (sanitized.length) {
          props[field.name] = sanitized;
        } else {
          delete props[field.name];
        }
      } else if (
        (field.type === 'eventName' ||
          field.type === 'eventNames' ||
          field.type === 'propertyName' ||
          field.type === 'text') &&
        typeof props[field.name] === 'string'
      ) {
        const trimmed = props[field.name].trim();
        if (trimmed) {
          props[field.name] = trimmed;
        } else if (!field.required && field.defaultValue == null) {
          delete props[field.name];
        }
      }
    }

    const config: BoardComponentConfig = {
      type: selectedDef.type,
      ...(needsWebsite && isOpenType && resolvedEntityId
        ? { entityType: resolvedEntityType, entityId: resolvedEntityId }
        : {}),
      title,
      description,
    };

    if (Object.keys(props).length > 0) {
      config.props = props;
    }

    onSelect(config);
  };

  const [previewConfigValues, setPreviewConfigValues] = useState(configValues);
  const [previewDefType, setPreviewDefType] = useState(selectedDef?.type);

  useEffect(() => {
    if (previewDefType !== selectedDef?.type) {
      setPreviewDefType(selectedDef?.type);
      setPreviewConfigValues(configValues);
      return;
    }

    const timer = setTimeout(() => setPreviewConfigValues(configValues), 300);
    return () => clearTimeout(timer);
  }, [selectedDef?.type, configValues, previewDefType]);

  const previewConfig: BoardComponentConfig | null = useMemo(
    () =>
      selectedDef
        ? {
            type: selectedDef.type,
            props: {
              ...selectedDef.defaultProps,
              ...(previewDefType === selectedDef.type ? previewConfigValues : {}),
            },
          }
        : null,
    [selectedDef, previewDefType, previewConfigValues],
  );

  const canSave =
    !!selectedDef &&
    isSelectedDefSupported &&
    hasRequiredConfig &&
    (!needsWebsite || !!resolvedEntityId);
  const availableDefinitions = useMemo(
    () =>
      allDefinitions.filter(
        def =>
          def.type === selectedDef?.type || isBoardComponentSupported(def.type, activeEntityType),
      ),
    [allDefinitions, selectedDef?.type, activeEntityType],
  );
  const groupedDefinitions = useMemo(() => {
    const order = new Map(COMPONENT_GROUP_ORDER.map((group, index) => [group, index]));
    const groups = new Map<string, ComponentDefinition[]>();

    for (const def of availableDefinitions) {
      const group = def.group ?? 'Other';
      const items = groups.get(group) ?? [];
      items.push(def);
      groups.set(group, items);
    }

    return Array.from(groups.entries())
      .sort(([a], [b]) => {
        const left = order.get(a) ?? Number.MAX_SAFE_INTEGER;
        const right = order.get(b) ?? Number.MAX_SAFE_INTEGER;

        if (left !== right) {
          return left - right;
        }

        return a.localeCompare(b);
      })
      .map(([group, definitions]) => ({
        group,
        definitions,
      }));
  }, [availableDefinitions]);

  return (
    <Column gap="4">
      <Row
        gap="6"
        style={{
          height: isMobile ? 'auto' : 600,
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: 'stretch',
        }}
      >
        <Column
          gap="3"
          style={{
            width: isMobile ? '100%' : 300,
            flexShrink: 0,
            overflowY: isMobile ? 'visible' : 'auto',
          }}
        >
          <Text weight="bold">{t(labels.properties)}</Text>

          {needsWebsite && isOpenType && (
            <>
              <Column gap="2">
                <Text size="sm" color="muted">
                  {t(labels.type)}
                </Text>
                <Select
                  value={selectedEntityType}
                  onChange={value => handleEntityTypeChange(value as string)}
                >
                  <ListItem id={BOARD_ENTITY_TYPES.website}>{t(labels.website)}</ListItem>
                  <ListItem id={BOARD_ENTITY_TYPES.pixel}>{t(labels.pixel)}</ListItem>
                  <ListItem id={BOARD_ENTITY_TYPES.link}>{t(labels.link)}</ListItem>
                </Select>
              </Column>
              <Column gap="2">
                <Text size="sm" color="muted">
                  {selectedEntityType === BOARD_ENTITY_TYPES.pixel
                    ? t(labels.pixel)
                    : selectedEntityType === BOARD_ENTITY_TYPES.link
                      ? t(labels.link)
                      : t(labels.website)}
                </Text>
                {selectedEntityType === BOARD_ENTITY_TYPES.pixel ? (
                  <PixelSelect
                    pixelId={selectedEntityId}
                    teamId={teamId}
                    placeholder={t(labels.selectPixel)}
                    onChange={value => setSelectedEntityId(value as string)}
                  />
                ) : selectedEntityType === BOARD_ENTITY_TYPES.link ? (
                  <LinkSelect
                    linkId={selectedEntityId}
                    teamId={teamId}
                    placeholder={t(labels.selectLink)}
                    onChange={value => setSelectedEntityId(value as string)}
                  />
                ) : (
                  <WebsiteSelect
                    websiteId={selectedEntityId}
                    teamId={teamId}
                    placeholder={t(labels.selectWebsite)}
                    onChange={value => setSelectedEntityId(value as string)}
                  />
                )}
              </Column>
            </>
          )}

          <Column gap="2">
            <Text size="sm" color="muted">
              {t(labels.title)}
            </Text>
            <TextField value={title} onChange={setTitle} autoComplete="off" />
          </Column>

          <Column gap="2">
            <Text size="sm" color="muted">
              {t(labels.description)}
            </Text>
            <TextField value={description} onChange={setDescription} autoComplete="off" />
          </Column>

          {selectedDef?.configFields && selectedDef.configFields.length > 0 && (
            <Column gap="3">
              {selectedDef.configFields
                .filter(field => field.when?.(configValues) !== false)
                .map((field: ConfigField) => (
                  <Column key={field.name} gap="2">
                    <Text size="sm" color="muted">
                      {field.label}
                      {field.required ? ' *' : ''}
                    </Text>

                    {field.type === 'select' && (
                      <Select
                        aria-label={field.label}
                        value={String(configValues[field.name] ?? field.defaultValue ?? '')}
                        onChange={value => handleConfigChange(field.name, value as string)}
                        maxHeight={300}
                        popoverProps={{ style: { width: 220 } }}
                      >
                        {(field.optionsByEntityType?.[activeEntityType] ?? field.options)?.map(
                          option => (
                            <ListItem key={option.value} id={option.value}>
                              {option.label}
                            </ListItem>
                          ),
                        )}
                      </Select>
                    )}

                    {field.type === 'text' && (
                      <TextField
                        aria-label={field.label}
                        value={String(configValues[field.name] ?? field.defaultValue ?? '')}
                        onChange={(value: string) => handleConfigChange(field.name, value)}
                        placeholder={field.placeholder}
                      />
                    )}

                    {field.type === 'number' && (
                      <TextField
                        aria-label={field.label}
                        type="number"
                        value={String(configValues[field.name] ?? field.defaultValue ?? '')}
                        onChange={(value: string) => handleConfigChange(field.name, value)}
                        placeholder={field.placeholder}
                      />
                    )}

                    {field.type === 'textarea' && (
                      <TextField
                        aria-label={field.label}
                        asTextArea
                        value={String(configValues[field.name] ?? field.defaultValue ?? '')}
                        onChange={(value: string) => handleConfigChange(field.name, value)}
                        style={{ minHeight: 200 }}
                      />
                    )}

                    {field.type === 'report' && (
                      <>
                        <Select
                          aria-label={field.label}
                          value={String(configValues[field.name] ?? field.defaultValue ?? '')}
                          onChange={value => handleConfigChange(field.name, value as string)}
                          maxHeight={300}
                          popoverProps={{ style: { width: 220 } }}
                        >
                          {(reportOptionsByType[field.reportType ?? ''] ?? []).map(option => (
                            <ListItem key={option.id} id={option.id}>
                              {option.name}
                            </ListItem>
                          ))}
                        </Select>
                        {isLoadingReportOptions && (
                          <Text size="xs" color="muted">
                            Loading options...
                          </Text>
                        )}
                        {!isLoadingReportOptions &&
                          resolvedEntityId &&
                          (reportOptionsByType[field.reportType ?? '']?.length ?? 0) === 0 && (
                            <Text size="xs" color="muted">
                              No saved items found.
                            </Text>
                          )}
                      </>
                    )}

                    {(field.type === 'eventName' || field.type === 'eventNames') && (
                      <EventNameConfigInput
                        websiteId={resolvedEntityId ?? ''}
                        value={
                          Array.isArray(configValues[field.name])
                            ? configValues[field.name].join(', ')
                            : String(configValues[field.name] ?? '')
                        }
                        multiple={field.type === 'eventNames'}
                        placeholder={field.placeholder}
                        onChange={value => handleConfigChange(field.name, value)}
                      />
                    )}

                    {field.type === 'propertyName' && (
                      <PropertyNameConfigInput
                        websiteId={resolvedEntityId ?? ''}
                        eventName={String(configValues[field.eventField ?? 'eventName'] ?? '')}
                        value={String(configValues[field.name] ?? '')}
                        placeholder={field.placeholder}
                        onChange={value => handleConfigChange(field.name, value)}
                      />
                    )}

                    {field.type === 'eventFilters' && (
                      <EventFiltersConfig
                        websiteId={resolvedEntityId ?? ''}
                        eventName={
                          Array.isArray(configValues[field.eventField ?? 'eventName'])
                            ? configValues[field.eventField ?? 'eventName'].join(', ')
                            : String(configValues[field.eventField ?? 'eventName'] ?? '')
                        }
                        filters={
                          Array.isArray(configValues[field.name])
                            ? (configValues[field.name] as EventFilterSpec[])
                            : []
                        }
                        onChange={value => handleConfigChange(field.name, value)}
                      />
                    )}
                  </Column>
                ))}
            </Column>
          )}
        </Column>

        <Column
          gap="3"
          height={isMobile ? undefined : '100%'}
          style={{
            width: isMobile ? '100%' : 280,
            flexShrink: 0,
            minWidth: 0,
            minHeight: isMobile ? 320 : 0,
          }}
        >
          <Text weight="bold">Components</Text>
          <Column
            border={isMobile ? 'top' : 'left'}
            paddingTop={isMobile ? '4' : undefined}
            paddingLeft={isMobile ? undefined : '4'}
            height="100%"
            style={{ minHeight: 0 }}
          >
            {hasSelectedEntity ? (
              <Column gap="1" height="100%" style={{ overflowY: 'auto', minHeight: 0 }}>
                {groupedDefinitions.map(({ group, definitions }) => (
                  <Column key={group} gap="1" paddingBottom="2">
                    <Text size="sm" color="muted" weight="bold">
                      {group}
                    </Text>
                    {definitions.map(def => {
                      const Icon = def.icon;

                      return (
                        <Row
                          key={def.type}
                          className={widgetStyles.pickerItem}
                          role="button"
                          aria-pressed={selectedDef?.type === def.type}
                          tabIndex={0}
                          gap="3"
                          alignItems="flex-start"
                          paddingX="3"
                          paddingY="2"
                          borderRadius
                          backgroundColor={
                            selectedDef?.type === def.type ? 'surface-sunken' : undefined
                          }
                          hover={{ backgroundColor: 'surface-sunken' }}
                          onClick={() => handleSelectComponent(def)}
                          onKeyDown={event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleSelectComponent(def);
                            }
                          }}
                        >
                          <Icon size={16} />
                          <Column gap="1">
                            <Text
                              size="sm"
                              weight={selectedDef?.type === def.type ? 'bold' : undefined}
                            >
                              {def.name}
                            </Text>
                            <Text size="xs" color="muted">
                              {def.description}
                            </Text>
                          </Column>
                        </Row>
                      );
                    })}
                  </Column>
                ))}
              </Column>
            ) : (
              <Column alignItems="center" justifyContent="center" height="100%">
                <Text color="muted">{t(messages.selectBoardEntityFirst)}</Text>
              </Column>
            )}
          </Column>
        </Column>

        <Column
          gap="3"
          flexGrow={1}
          height={isMobile ? undefined : '100%'}
          style={{ minWidth: 0, minHeight: isMobile ? 360 : 0 }}
        >
          <Text weight="bold">Preview</Text>
          <Column
            border={isMobile ? 'top' : 'left'}
            paddingTop={isMobile ? '4' : undefined}
            paddingLeft={isMobile ? undefined : '4'}
            height="100%"
            style={{ minWidth: 0 }}
          >
            {hasSelectedEntity && previewConfig && (!needsWebsite || resolvedEntityId) ? (
              <BoardComponentRenderer
                config={previewConfig}
                websiteId={resolvedEntityId}
                entityType={resolvedEntityType}
                isPreview
              />
            ) : (
              <Column alignItems="center" justifyContent="center" height="100%">
                <Text color="muted">
                  {!hasSelectedEntity
                    ? t(messages.selectBoardEntityFirst)
                    : resolvedEntityId
                      ? t(messages.selectComponentPreview)
                      : t(messages.selectBoardEntityFirst)}
                </Text>
              </Column>
            )}
          </Column>
        </Column>
      </Row>

      <Row justifyContent="flex-end" gap="2" paddingTop="4">
        <Button variant="quiet" onPress={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button variant="primary" onPress={handleAdd} isDisabled={!canSave}>
          {t(labels.save)}
        </Button>
      </Row>
    </Column>
  );
}

function LookupComboBox({
  ariaLabel,
  items,
  value,
  placeholder,
  isLoading,
  error,
  emptyMessage,
  errorMessage,
  onSelect,
  onInputChange,
}: {
  ariaLabel: string;
  items: string[];
  value: string;
  placeholder?: string;
  isLoading: boolean;
  error: unknown;
  emptyMessage: string;
  errorMessage: string;
  onSelect: (selected: string | null) => void;
  onInputChange: (value: string) => void;
}) {
  return (
    <ComboBox
      aria-label={ariaLabel}
      items={items}
      inputValue={value}
      placeholder={placeholder}
      onChange={onSelect}
      onInputValueChange={onInputChange}
      renderEmptyState={() =>
        isLoading ? (
          <Loading placement="center" icon="dots" />
        ) : error ? (
          <Empty message={errorMessage} />
        ) : (
          <Empty message={emptyMessage} />
        )
      }
    >
      {items.map(item => (
        <ListItem key={item} id={item}>
          {item}
        </ListItem>
      ))}
    </ComboBox>
  );
}

function EventNameConfigInput({
  websiteId,
  value,
  multiple,
  placeholder,
  onChange,
}: {
  websiteId: string;
  value: string;
  multiple?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const { get, useQuery } = useApi();
  const { startAt, endAt } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const search = useDebounce(value.split(',').at(-1)?.trim() ?? '', 250);
  const query = useQuery<Array<{ x: string; y: number }>>({
    queryKey: ['board:event-name-options', { websiteId, startAt, endAt, search, ...filters }],
    queryFn: () =>
      get(`/websites/${websiteId}/metrics`, {
        startAt,
        endAt,
        type: 'event',
        limit: 100,
        search: search || undefined,
        ...filters,
      }),
    enabled: !!websiteId,
    staleTime: 60_000,
  });
  const items = useMemo(() => query.data?.map(item => item.x) ?? [], [query.data]);

  const selectValue = (selected: string | null) => {
    if (!selected) return;
    if (!multiple) {
      onChange(selected);
      return;
    }

    const prefix = value
      .split(',')
      .slice(0, -1)
      .map(item => item.trim())
      .filter(Boolean);
    onChange([...new Set([...prefix, selected])].join(', '));
  };

  return (
    <LookupComboBox
      ariaLabel={multiple ? 'Event names' : 'Event name'}
      items={items}
      value={value}
      placeholder={placeholder}
      isLoading={query.isLoading}
      error={query.error}
      emptyMessage="No event names found."
      errorMessage="Could not load event names. You can still type a value."
      onSelect={selectValue}
      onInputChange={onChange}
    />
  );
}

function PropertyNameConfigInput({
  websiteId,
  eventName,
  value,
  placeholder,
  onChange,
}: {
  websiteId: string;
  eventName: string;
  value: string;
  placeholder?: string;
  onChange: (value: string, dataType?: number) => void;
}) {
  const { get, useQuery } = useApi();
  const { startAt, endAt } = useDateParameters();
  const search = useDebounce(value, 250);
  const scopedEvent = eventName.split(',')[0]?.trim();
  const query = useQuery<Array<{ propertyName: string; dataType?: number }>>({
    queryKey: ['board:event-property-options', { websiteId, scopedEvent, search, startAt, endAt }],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/properties`, {
        startAt,
        endAt,
        event: scopedEvent || undefined,
        propertyName: search || undefined,
      }),
    enabled: !!websiteId,
    staleTime: 60_000,
  });
  const items = useMemo(
    () => [...new Set(query.data?.map(item => item.propertyName) ?? [])],
    [query.data],
  );

  return (
    <LookupComboBox
      ariaLabel="Property name"
      items={items}
      value={value}
      placeholder={placeholder}
      isLoading={query.isLoading}
      error={query.error}
      emptyMessage="No event properties found."
      errorMessage="Could not load properties. You can still type a value."
      onSelect={selected => {
        const next = selected ?? '';
        onChange(next, query.data?.find(item => item.propertyName === next)?.dataType);
      }}
      onInputChange={inputValue => onChange(inputValue)}
    />
  );
}

function EventFiltersConfig({
  websiteId,
  eventName,
  filters,
  onChange,
}: {
  websiteId: string;
  eventName: string;
  filters: EventFilterSpec[];
  onChange: (filters: EventFilterSpec[]) => void;
}) {
  const update = (index: number, next: EventFilterSpec) => {
    onChange(filters.map((filter, filterIndex) => (filterIndex === index ? next : filter)));
  };

  return (
    <Column gap="2">
      {filters.map((filter, index) => (
        <EventFilterConfigRow
          key={index}
          websiteId={websiteId}
          eventName={eventName}
          filter={filter}
          onChange={next => update(index, next)}
          onRemove={() => onChange(filters.filter((_, filterIndex) => filterIndex !== index))}
        />
      ))}
      <Button
        size="sm"
        variant="quiet"
        onPress={() => onChange([...filters, { property: '', operator: 'eq', value: '' }])}
      >
        <Icon size="sm">
          <Plus />
        </Icon>
        Add filter
      </Button>
    </Column>
  );
}

function EventFilterConfigRow({
  websiteId,
  eventName,
  filter,
  onChange,
  onRemove,
}: {
  websiteId: string;
  eventName: string;
  filter: EventFilterSpec;
  onChange: (filter: EventFilterSpec) => void;
  onRemove: () => void;
}) {
  return (
    <div className={widgetStyles.filterRow}>
      <div className={widgetStyles.filterRowTop}>
        <PropertyNameConfigInput
          websiteId={websiteId}
          eventName={eventName}
          value={filter.property}
          placeholder="Property"
          onChange={(property, dataType) => onChange({ ...filter, property, dataType })}
        />
        <Button size="sm" variant="quiet" aria-label="Remove filter" onPress={onRemove}>
          <Icon size="sm">
            <X />
          </Icon>
        </Button>
      </div>
      <div className={widgetStyles.filterRowBottom}>
        <Select
          aria-label="Filter operator"
          value={filter.operator}
          onChange={operator =>
            onChange({ ...filter, operator: operator as EventFilterSpec['operator'] })
          }
        >
          <ListItem id="eq">is</ListItem>
          <ListItem id="neq">is not</ListItem>
          <ListItem id="c">contains</ListItem>
          <ListItem id="dnc">does not contain</ListItem>
        </Select>
        <EventFilterValueInput
          websiteId={websiteId}
          eventName={eventName}
          filter={filter}
          onChange={value => onChange({ ...filter, value })}
        />
      </div>
    </div>
  );
}

function EventFilterValueInput({
  websiteId,
  eventName,
  filter,
  onChange,
}: {
  websiteId: string;
  eventName: string;
  filter: EventFilterSpec;
  onChange: (value: string) => void;
}) {
  const { get, useQuery } = useApi();
  const { startAt, endAt } = useDateParameters();
  const scopedEvent = eventName.split(',')[0]?.trim();
  const debouncedProperty = useDebounce(filter.property.trim(), 250);
  const query = useQuery<Array<{ value: string | null }>>({
    queryKey: [
      'board:event-filter-values',
      { websiteId, scopedEvent, property: debouncedProperty, startAt, endAt },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/values`, {
        startAt,
        endAt,
        eventName: scopedEvent || undefined,
        propertyName: debouncedProperty,
        dataType: filter.dataType,
      }),
    enabled: !!(websiteId && debouncedProperty),
    staleTime: 60_000,
  });
  const items = useMemo(
    () => query.data?.flatMap(item => (item.value == null ? [] : [item.value])) ?? [],
    [query.data],
  );

  return (
    <LookupComboBox
      ariaLabel="Filter value"
      items={items}
      value={filter.value}
      placeholder="Value"
      isLoading={query.isLoading}
      error={query.error}
      emptyMessage="No property values found."
      errorMessage="Could not load values. You can still type a value."
      onSelect={value => onChange(value ?? '')}
      onInputChange={onChange}
    />
  );
}
