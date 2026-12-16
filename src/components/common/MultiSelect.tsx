import { MultiSelect as GrafanaMultiSelect } from '@grafana/ui';
import type { ReactNode } from 'react';

export interface MultiSelectProps {
  items: string[];
  label: string;
  formatValue?: (value: string) => string;
  value?: string[];
  onChange: (values: string[]) => void;
  searchValue?: string;
  onSearch?: (value: string) => void;
  renderEmptyState?: () => ReactNode;
}

export function MultiSelect({
  value = [],
  onChange,
  searchValue,
  onSearch,
  items,
  label,
  formatValue,
  renderEmptyState,
}: MultiSelectProps) {
  const option = (value: string) => ({ value, label: formatValue?.(value) ?? value });

  return (
    <GrafanaMultiSelect<string>
      aria-label={label}
      value={value.map(option)}
      options={items.map(option)}
      onChange={selected => onChange(selected.map(item => item.value))}
      filterOption={null}
      inputValue={searchValue}
      onInputChange={(nextValue, meta) => {
        if (meta.action === 'input-change') {
          onSearch?.(nextValue);
        }
      }}
      closeMenuOnSelect={false}
      blurInputOnSelect={false}
      maxMenuHeight={320}
      components={renderEmptyState ? { NoOptionsMessage: renderEmptyState } : undefined}
    />
  );
}
