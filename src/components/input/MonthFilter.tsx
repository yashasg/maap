import { clientComponent } from '@/app/clientComponent';
import { useDateRange, useNavigation } from '@/components/hooks';
import { getMonthDateRangeValue } from '@/lib/date';

const MonthSelect = clientComponent(
  async () => (await import('./MonthSelect')).MonthSelect,
  <progress aria-label="Loading" style={{ height: 32 }} />,
);

export function MonthFilter() {
  const { router, updateParams } = useNavigation();
  const {
    dateRange: { startDate },
  } = useDateRange();

  const handleMonthSelect = (date: Date) => {
    const range = getMonthDateRangeValue(date);

    router.push(updateParams({ date: range, offset: undefined }));
  };

  return <MonthSelect date={startDate} onChange={handleMonthSelect} />;
}
