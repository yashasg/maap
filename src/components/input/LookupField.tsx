import { endOfDay, subMonths } from 'date-fns';
import { useMemo, useState } from 'react';
import { ComboBox, type ComboBoxProps } from '@/components/common/ComboBox';
import { Empty } from '@/components/common/Empty';
import { useMessages, useWebsiteValuesQuery } from '@/components/hooks';
import { useDebounce } from '@/components/hooks/useDebounce';

export interface LookupFieldProps extends Omit<ComboBoxProps, 'items' | 'onChange'> {
  websiteId: string;
  type: string;
  value: string;
  allowCustomValue?: boolean;
  onChange: (value: string) => void;
  onValueChange?: (value: string) => void;
}

export function LookupField({
  websiteId,
  type,
  value,
  allowCustomValue,
  onChange,
  onValueChange,
  ...props
}: LookupFieldProps) {
  const { t, messages } = useMessages();
  const [search, setSearch] = useState(value);
  const searchValue = useDebounce(search, 300);
  const startDate = subMonths(endOfDay(new Date()), 6);
  const endDate = endOfDay(new Date());

  const { data, isLoading } = useWebsiteValuesQuery({
    websiteId,
    type,
    search: searchValue,
    startDate,
    endDate,
  });

  const items: string[] = useMemo(() => {
    return data?.map(({ value }) => value) || [];
  }, [data]);

  const options = useMemo(() => {
    if (allowCustomValue && value && !items.includes(value)) {
      return [value, ...items];
    }

    return items;
  }, [allowCustomValue, items, value]);

  return (
    <ComboBox
      aria-label="LookupField"
      {...props}
      items={options}
      inputValue={value ?? ''}
      onInputValueChange={value => {
        setSearch(value);
        onChange?.(value);
        onValueChange?.(value);
      }}
      renderEmptyState={() =>
        isLoading ? (
          <progress aria-label="Loading" />
        ) : (
          <Empty message={t(messages.noResultsFound)} />
        )
      }
    />
  );
}
