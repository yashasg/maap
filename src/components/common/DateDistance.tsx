import { formatDistanceToNow } from 'date-fns';
import { useLocale, useTimezone } from '@/components/hooks';
import { isInvalidDate } from '@/lib/date';

export function DateDistance({ date }: { date: Date }) {
  const { formatTimezoneDate } = useTimezone();
  const { dateLocale } = useLocale();

  if (!date || isInvalidDate(date)) {
    return null;
  }

  const isoDate = date.toISOString();
  return (
    <time dateTime={isoDate} title={formatTimezoneDate(isoDate, 'PPPpp')}>
      {formatDistanceToNow(date, { addSuffix: true, locale: dateLocale })}
    </time>
  );
}
