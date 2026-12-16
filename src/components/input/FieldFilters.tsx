import type { SelectableValue } from '@grafana/data';
import { Button, Dropdown, Field, Menu, Select, Stack, Text, useTheme2 } from '@grafana/ui';
import { endOfDay, subMonths } from 'date-fns';
import { Empty } from '@/components/common/Empty';
import { FilterRecord } from '@/components/common/FilterRecord';
import { type FieldGroup, useFields, useMessages, useMobile } from '@/components/hooks';
import { Plus } from '@/components/icons';

export interface FieldFiltersProps {
  websiteId?: string;
  value?: { name: string; operator: string; value: string }[];
  exclude?: string[];
  match?: string;
  onChange?: (data: any) => void;
  onMatchChange?: (match: string) => void;
}

export function FieldFilters({
  websiteId,
  value: valueProp,
  exclude = [],
  match = 'all',
  onChange,
  onMatchChange,
}: FieldFiltersProps) {
  // Segments saved through the API, or by older versions, may have no filters.
  const value = valueProp ?? [];
  const { t, labels, messages } = useMessages();
  const { fields, groupLabels } = useFields();
  const theme = useTheme2();
  const startDate = subMonths(endOfDay(new Date()), 6);
  const endDate = endOfDay(new Date());
  const { isMobile } = useMobile();

  const groupedFields = fields
    .filter(({ name }) => !exclude.includes(name))
    .reduce(
      (acc, field) => {
        const group = field.group;
        if (!acc[group]) {
          acc[group] = [];
        }
        acc[group].push(field);
        return acc;
      },
      {} as Record<FieldGroup, typeof fields>,
    );

  const updateFilter = (index: number, props: Record<string, any>) => {
    onChange?.(value.map((filter, i) => (i === index ? { ...filter, ...props } : filter)));
  };

  const handleAdd = (name: string) => {
    onChange?.(value.concat({ name, operator: 'eq', value: '' }));
  };

  const handleChange = (index: number, val: string) => {
    updateFilter(index, { value: val });
  };

  const handleSelect = (index: number, operator: string) => {
    updateFilter(index, { operator });
  };

  const handleRemove = (index: number) => {
    onChange?.(value.filter((_, i) => i !== index));
  };

  const addMenu = (
    <Menu ariaLabel={t(labels.add)} size="sm">
      {groupLabels.map(({ key: groupKey, label }) => {
        const groupFields = groupedFields[groupKey];
        if (!groupFields || groupFields.length === 0) return null;

        return (
          <Menu.Group key={groupKey} label={label}>
            {groupFields.map(field => (
              <Menu.Item
                key={field.name}
                label={field.filterLabel}
                onClick={() => handleAdd(field.name)}
              />
            ))}
          </Menu.Group>
        );
      })}
    </Menu>
  );

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : '180px minmax(0, 1fr)',
        gap: isMobile ? 16 : 24,
        overflow: 'hidden',
      }}
    >
      {isMobile ? (
        <div>
          <Dropdown overlay={addMenu} placement="bottom-start">
            <Button size="sm" variant="secondary" aria-label={t(labels.add)}>
              <Plus size={16} />
            </Button>
          </Dropdown>
        </div>
      ) : (
        <aside style={{ borderRight: `1px solid ${theme.colors.border.weak}`, paddingRight: 12 }}>
          <Stack direction="column" gap={2}>
            {groupLabels.map(({ key: groupKey, label }) => {
              const groupFields = groupedFields[groupKey];
              if (!groupFields || groupFields.length === 0) return null;

              return (
                <Stack key={groupKey} direction="column" gap={0.5}>
                  <Text color="secondary" weight="medium">
                    {label}
                  </Text>
                  {groupFields.map(field => (
                    <Button
                      key={field.name}
                      variant="secondary"
                      fill="text"
                      fullWidth
                      style={{ justifyContent: 'flex-start' }}
                      onClick={() => handleAdd(field.name)}
                    >
                      {field.filterLabel}
                    </Button>
                  ))}
                </Stack>
              );
            })}
          </Stack>
        </aside>
      )}
      <div style={{ contain: 'layout', minWidth: 0, overflow: 'auto' }}>
        <Stack direction="column" gap={2}>
          {onMatchChange && (
            <div style={{ width: 150 }}>
              <Field label={t(labels.match)} noMargin>
                <Select<string>
                  value={match}
                  options={[
                    { label: t(labels.matchAll), value: 'all' },
                    { label: t(labels.matchAny), value: 'any' },
                  ]}
                  onChange={(option: SelectableValue<string>) => {
                    if (option.value) onMatchChange(option.value);
                  }}
                />
              </Field>
            </div>
          )}
          {value.map((filter, index) => {
            return (
              <FilterRecord
                key={`${filter.name}-${index}`}
                websiteId={websiteId}
                type={filter.name}
                startDate={startDate}
                endDate={endDate}
                {...filter}
                onSelect={(_name, operator) => handleSelect(index, operator)}
                onRemove={() => handleRemove(index)}
                onChange={(_name, val) => handleChange(index, val)}
              />
            );
          })}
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
  );
}
