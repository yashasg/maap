import { Label, Select } from '@grafana/ui';
import { type ReactNode, type Ref, useId, useMemo, useState } from 'react';

export interface ComboBoxProps {
  items: string[];
  value?: string | null;
  inputValue?: string;
  onChange?: (value: string | null) => void;
  onInputValueChange?: (
    value: string,
    details: { reason: 'input-change' | 'item-press' | 'clear' },
  ) => void;
  renderEmptyState?: () => ReactNode;
  ref?: Ref<HTMLElement>;
  onBlur?: () => void;
  name?: string;
  id?: string;
  label?: string;
  'aria-label'?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  showClear?: boolean;
}

export function ComboBox({
  items,
  value,
  inputValue,
  onChange,
  onInputValueChange,
  renderEmptyState,
  ref,
  label,
  id,
  showClear,
  ...props
}: ComboBoxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [editing, setEditing] = useState(false);
  const selected = inputValue ?? value;
  const options = useMemo(() => items.map(value => ({ value, label: value })), [items]);

  // Grafana Combobox only reports committed selections. These fields also persist free text.
  return (
    <div style={{ minWidth: 0 }}>
      {label && <Label htmlFor={inputId}>{label}</Label>}
      <Select
        {...props}
        inputId={inputId}
        selectRef={ref}
        options={options}
        filterOption={null}
        inputValue={inputValue == null ? undefined : editing ? inputValue : ''}
        value={selected == null ? null : { label: selected, value: selected }}
        onFocus={() => setEditing(true)}
        onOpenMenu={() => setEditing(true)}
        onCloseMenu={() => setEditing(false)}
        isClearable={showClear}
        maxMenuHeight={400}
        tabSelectsValue={false}
        components={renderEmptyState ? { NoOptionsMessage: renderEmptyState } : undefined}
        onInputChange={(text, { action }) => {
          if (action === 'input-change') onInputValueChange?.(text, { reason: action });
        }}
        onChange={option => {
          if (onChange) onChange(option?.value ?? null);
          else
            onInputValueChange?.(option?.value ?? '', { reason: option ? 'item-press' : 'clear' });
        }}
      />
    </div>
  );
}
