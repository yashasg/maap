import { Button, getInputStyles, Stack, Text, useTheme2 } from '@grafana/ui';
import { isAfter } from 'date-fns';
import { useMemo } from 'react';
import { useDateRange, useDateRangeQuery, useMessages, useNavigation } from '@/components/hooks';
import { ChevronRight } from '@/components/icons';
import { getDateRangeValue } from '@/lib/date';
import { DateFilter } from './DateFilter';

export interface WebsiteDateFilterProps {
  websiteId?: string;
  compare?: string;
  showAllTime?: boolean;
  showButtons?: boolean;
  allowCompare?: boolean;
}

export function WebsiteDateFilter({
  websiteId,
  showAllTime = true,
  showButtons = true,
  allowCompare,
}: WebsiteDateFilterProps) {
  const { dateRange, isAllTime, isCustomRange } = useDateRange();
  const { t, labels } = useMessages();
  const theme = useTheme2();
  const {
    router,
    updateParams,
    query: { compare = 'prev', offset = 0 },
  } = useNavigation();
  const disableForward = isAllTime || isAfter(dateRange.endDate, new Date());
  const showCompare = allowCompare && !isAllTime;

  const websiteDateRange = useDateRangeQuery(websiteId);
  const { startDate, endDate } = websiteDateRange;
  const hasData = startDate && endDate;

  const handleChange = (date: string) => {
    if (date === 'all' && hasData) {
      router.push(
        updateParams({
          date: `${getDateRangeValue(websiteDateRange.startDate, websiteDateRange.endDate)}:all`,
          offset: undefined,
          page: 1,
        }),
      );
    } else {
      router.push(updateParams({ date, offset: undefined, unit: undefined, page: 1 }));
    }
  };

  const handleIncrement = (increment: number) => {
    router.push(updateParams({ offset: Number(offset) + increment }));
  };

  const dateValue = useMemo(() => {
    return offset !== 0
      ? getDateRangeValue(dateRange.startDate, dateRange.endDate)
      : dateRange.value;
  }, [dateRange, offset]);

  return (
    <Stack alignItems="center" wrap="wrap">
      {showButtons && !isAllTime && !isCustomRange && (
        <Stack gap={0.5}>
          <Button
            onClick={() => handleIncrement(-1)}
            variant="secondary"
            fill="outline"
            aria-label={t(labels.previousPeriod)}
          >
            <span style={{ display: 'inline-flex', transform: 'rotate(180deg)' }}>
              <ChevronRight size={16} />
            </span>
          </Button>
          <Button
            onClick={() => handleIncrement(1)}
            variant="secondary"
            fill="outline"
            disabled={disableForward}
            aria-label={t(labels.nextPeriod)}
          >
            <ChevronRight size={16} />
          </Button>
        </Stack>
      )}
      <DateFilter
        value={dateValue}
        onChange={handleChange}
        showAllTime={Boolean(hasData && showAllTime)}
        renderDate={+offset !== 0}
      />
      {showCompare && (
        <Stack alignItems="center">
          <Text weight="bold">{t(labels.versus)}</Text>
          <select
            className={getInputStyles({ theme }).input}
            aria-label={t(labels.compare)}
            value={compare}
            onChange={event => router.push(updateParams({ compare: event.target.value }))}
            style={{ width: 200 }}
          >
            <option value="prev">{t(labels.previousPeriod)}</option>
            <option value="yoy">{t(labels.previousYear)}</option>
          </select>
        </Stack>
      )}
    </Stack>
  );
}
