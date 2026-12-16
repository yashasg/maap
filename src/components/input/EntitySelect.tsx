import type { SelectableValue } from '@grafana/data';
import { Select } from '@grafana/ui';
import type { AriaAttributes, CSSProperties, ReactNode, Ref } from 'react';
import { useState } from 'react';

export interface EntitySelectOption {
  id: string;
  name: string;
}

export interface EntitySelectProps {
  'aria-label'?: string;
  id?: string;
  name?: string;
  selectedId?: string;
  selectedName?: string;
  options: EntitySelectOption[];
  placeholder?: string;
  isLoading?: boolean;
  isCollapsed?: boolean;
  icon?: ReactNode;
  emptyMessage: string;
  onChange?: (id: string) => void;
  onSearch?: (search: string) => void;
  onBlur?: () => void;
  ref?: Ref<HTMLElement>;
  autoFocus?: boolean;
  disabled?: boolean;
  isDisabled?: boolean;
  className?: string;
  buttonProps?: {
    className?: string;
    style?: CSSProperties;
  };
  'aria-describedby'?: string;
  'aria-invalid'?: AriaAttributes['aria-invalid'];
}

export type EntityPickerProps = Omit<
  EntitySelectProps,
  'selectedId' | 'selectedName' | 'options' | 'icon' | 'emptyMessage' | 'onSearch'
> & {
  teamId?: string;
  value?: string;
};

export function EntitySelect({
  id,
  name,
  selectedId,
  selectedName,
  options,
  placeholder,
  isLoading,
  isCollapsed,
  icon,
  emptyMessage,
  onChange,
  onSearch,
  onBlur,
  ref,
  autoFocus,
  disabled,
  isDisabled,
  className,
  buttonProps,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: EntitySelectProps) {
  const selectOptions = options.map(({ id: value, name: label }) => ({ value, label }));
  const [picked, setPicked] = useState<SelectableValue<string>>();
  const selectedValue = selectedId
    ? {
        value: selectedId,
        label:
          selectedName ??
          selectOptions.find(item => item.value === selectedId)?.label ??
          (picked?.value === selectedId ? picked.label : ''),
      }
    : null;

  const handleChange = (option: SelectableValue<string>) => {
    if (option.value) {
      setPicked(option);
      onChange?.(option.value);
    }
  };

  return (
    <div
      role={ariaDescribedBy ? 'group' : undefined}
      aria-describedby={ariaDescribedBy}
      className={[className, buttonProps?.className].filter(Boolean).join(' ') || undefined}
      style={buttonProps?.style}
    >
      <Select<
        string,
        {
          name?: string;
          'aria-invalid'?: AriaAttributes['aria-invalid'];
        }
      >
        name={name}
        aria-label={ariaLabel ?? placeholder}
        inputId={id}
        selectRef={ref}
        value={selectedValue}
        options={selectOptions}
        placeholder={isCollapsed ? '' : placeholder}
        prefix={
          icon && !isCollapsed ? (
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{icon}</span>
          ) : undefined
        }
        formatOptionLabel={(option, meta) =>
          meta.context === 'value' && isCollapsed ? '' : option.label
        }
        isLoading={isLoading}
        loadingMessage="Loading..."
        noOptionsMessage={emptyMessage}
        isSearchable
        filterOption={onSearch ? null : undefined}
        maxMenuHeight={480}
        autoFocus={autoFocus}
        disabled={disabled ?? isDisabled}
        aria-invalid={ariaInvalid}
        onBlur={onBlur}
        onInputChange={(value, meta) => {
          if (meta.action === 'input-change') {
            onSearch?.(value);
          }
        }}
        onCloseMenu={() => onSearch?.('')}
        onChange={handleChange}
      />
    </div>
  );
}
