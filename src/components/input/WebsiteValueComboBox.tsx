import { useEffect, useMemo, useState } from 'react';
import { ComboBox, type ComboBoxProps } from '@/components/common/ComboBox';
import { Empty } from '@/components/common/Empty';
import { useMessages, useTimezone, useWebsiteValuesQuery } from '@/components/hooks';
import { useDebounce } from '@/components/hooks/useDebounce';

const DEFAULT_PLACEHOLDER = 'Select an item';

export interface WebsiteValueComboBoxProps
  extends Omit<ComboBoxProps, 'inputValue' | 'items' | 'onChange' | 'onInputValueChange'> {
  websiteId: string;
  type: string;
  additionalType?: string;
  startDate: Date;
  endDate: Date;
  value: string;
  onChange: (value: string) => void;
}

export function WebsiteValueComboBox({
  websiteId,
  type,
  additionalType = '',
  startDate,
  endDate,
  value,
  onChange,
  label,
  className,
  placeholder = DEFAULT_PLACEHOLDER,
  ...props
}: WebsiteValueComboBoxProps) {
  const { t, messages } = useMessages();
  const { toUtc } = useTimezone();
  const [search, setSearch] = useState(value);
  const searchValue = useDebounce(search, 300);
  // startDate/endDate are profile-timezone wall-clock times, as useDateRange({ timezone }) returns them.
  const utcStartDate = toUtc(startDate);
  const utcEndDate = toUtc(endDate);
  const primaryQuery = useWebsiteValuesQuery({
    websiteId,
    type,
    search: searchValue,
    startDate: utcStartDate,
    endDate: utcEndDate,
  });
  const additionalQuery = useWebsiteValuesQuery({
    websiteId,
    type: additionalType,
    search: searchValue,
    startDate: utcStartDate,
    endDate: utcEndDate,
  });

  useEffect(() => {
    setSearch('');
  }, [type, additionalType]);

  const items = useMemo(() => {
    const values = [
      value,
      ...(primaryQuery.data || []).map(({ value }) => value),
      ...(additionalQuery.data || []).map(({ value }) => value),
    ].filter(Boolean);

    return [...new Set<string>(values)];
  }, [value, primaryQuery.data, additionalQuery.data]);

  return (
    <ComboBox
      {...props}
      className={className}
      label={label}
      aria-label={props['aria-label'] ?? label}
      items={items}
      inputValue={value}
      placeholder={placeholder}
      onInputValueChange={value => {
        setSearch(value);
        onChange(value);
      }}
      renderEmptyState={() =>
        primaryQuery.isLoading || additionalQuery.isLoading ? (
          <progress aria-label="Loading" />
        ) : (
          <Empty message={t(messages.noResultsFound)} />
        )
      }
    />
  );
}
