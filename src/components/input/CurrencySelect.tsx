import type { SelectableValue } from '@grafana/data';
import { Field, Select } from '@grafana/ui';
import type { Ref } from 'react';
import { useMessages } from '@/components/hooks';
import { CURRENCIES } from '@/lib/constants';

export function CurrencySelect({
  value,
  onChange,
  name,
  onBlur,
  ref,
  disabled,
}: {
  ref?: Ref<HTMLElement>;
  name?: string;
  onBlur?: () => void;
  disabled?: boolean;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const { t, labels } = useMessages();
  const options = CURRENCIES.map(({ id: value, name }) => ({
    value,
    label: `${value} — ${name}`,
  }));

  return (
    <Field label={t(labels.currency)}>
      <Select<string, { name?: string }>
        selectRef={ref}
        name={name}
        onBlur={onBlur}
        disabled={disabled}
        value={value}
        options={options}
        isSearchable
        maxMenuHeight={480}
        filterOption={(option, search) =>
          `${option.value}${option.label}`.toLowerCase().includes(search.toLowerCase())
        }
        onChange={(option: SelectableValue<string>) => {
          if (option.value) {
            onChange?.(option.value);
          }
        }}
      />
    </Field>
  );
}
