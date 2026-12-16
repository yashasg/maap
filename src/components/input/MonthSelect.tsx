import type { SelectableValue } from '@grafana/data';
import { Select, Stack } from '@grafana/ui';
import { useLocale } from '@/components/hooks';
import { formatDate } from '@/lib/date';

export function MonthSelect({
  date = new Date(),
  onChange,
}: {
  date?: Date;
  onChange?: (date: Date) => void;
}) {
  const { locale } = useLocale();
  const month = date.getMonth();
  const year = date.getFullYear();
  const currentYear = new Date().getFullYear();

  const months = [...Array(12)].map((_, i) => i);
  const years = [...Array(10)].map((_, i) => currentYear - i);

  const handleMonthChange = (month: number) => {
    const d = new Date(date);
    d.setMonth(month);
    onChange?.(d);
  };
  const handleYearChange = (year: number) => {
    const d = new Date(date);
    d.setFullYear(year);
    onChange?.(d);
  };

  return (
    <Stack direction="row" gap={1}>
      <Select
        aria-label="Month"
        value={month}
        options={months.map(value => ({
          value,
          label: formatDate(new Date(year, value, 1), 'MMMM', locale),
        }))}
        isSearchable={false}
        onChange={(option: SelectableValue<number>) => {
          if (option.value !== undefined) {
            handleMonthChange(option.value);
          }
        }}
      />
      <Select
        aria-label="Year"
        value={year}
        options={years.map(value => ({ value, label: String(value) }))}
        isSearchable={false}
        onChange={(option: SelectableValue<number>) => {
          if (option.value !== undefined) {
            handleYearChange(option.value);
          }
        }}
      />
    </Stack>
  );
}
