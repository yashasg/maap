import type { SelectableValue } from '@grafana/data';
import { Button, Field, Input, Select, Spinner } from '@grafana/ui';
import { useEffect, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { MultiSelect } from '@/components/common/MultiSelect';
import { useFilters, useFormat, useWebsiteValuesQuery } from '@/components/hooks';
import { X } from '@/components/icons';
import { isSearchOperator } from '@/lib/params';

export interface FilterRecordProps {
  websiteId?: string;
  type: string;
  startDate: Date;
  endDate: Date;
  name: string;
  operator: string;
  value: string | string[];
  onSelect?: (name: string, value: any) => void;
  onRemove?: (name: string) => void;
  onChange?: (name: string, value: string) => void;
}

function getSelectedValues(value: string | string[], operator: string) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  return isSearchOperator(operator) ? [value] : value.split(',');
}

export function FilterRecord({
  websiteId,
  type,
  startDate,
  endDate,
  name,
  operator,
  value,
  onSelect,
  onRemove,
  onChange,
}: FilterRecordProps) {
  const { fields, operators } = useFilters();
  const fieldLabel = fields.find(f => f.name === name)?.label;
  const isSearch = isSearchOperator(operator);
  const [selected, setSelected] = useState<string[]>(() => getSelectedValues(value, operator));
  const [search, setSearch] = useState('');
  const { formatValue } = useFormat();
  const { data, isLoading } = useWebsiteValuesQuery({
    websiteId,
    type,
    search,
    startDate,
    endDate,
  });
  const items = data?.filter(({ value }) => value) || [];

  useEffect(() => {
    setSelected(getSelectedValues(value, operator));
  }, [operator, value]);

  const handleSelectValue = (value: string) => {
    setSelected([value]);
    onChange?.(name, value);
  };

  const handleMultiSelectValue = (values: string[]) => {
    setSelected(values);
    onChange?.(name, values.join(','));
  };

  return (
    <Field label={fieldLabel} noMargin>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto',
          gap: 8,
          alignItems: 'start',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
            gap: 8,
            minWidth: 0,
          }}
        >
          <Select<string>
            aria-label={fieldLabel}
            value={operator}
            options={operators
              .filter(({ type }) => type === 'string')
              .map(({ name, label }) => ({ label, value: name }))}
            onChange={(option: SelectableValue<string>) => onSelect?.(name, option.value)}
          />
          {isSearch && (
            <Input
              aria-label="Filter value"
              value={selected[0] || ''}
              onChange={event => handleSelectValue(event.currentTarget.value)}
            />
          )}
          {!isSearch && (
            <MultiSelect
              label={fieldLabel ?? name}
              items={items.map(item => item.value)}
              value={selected}
              onChange={handleMultiSelectValue}
              searchValue={search}
              onSearch={setSearch}
              formatValue={value => formatValue(value, type)}
              renderEmptyState={() => (isLoading ? <Spinner /> : <Empty />)}
            />
          )}
        </div>
        <Button
          variant="secondary"
          fill="text"
          aria-label={`Remove ${fieldLabel ?? name}`}
          onClick={() => onRemove?.(name)}
        >
          <X size={16} aria-hidden />
        </Button>
      </div>
    </Field>
  );
}
