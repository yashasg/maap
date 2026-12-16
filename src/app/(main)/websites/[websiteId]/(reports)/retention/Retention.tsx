import { Box, Stack, useTheme2 } from '@grafana/ui';
import { differenceInCalendarDays } from 'date-fns';
import { useMemo } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { useLocale, useMessages, useRetentionQuery } from '@/components/hooks';
import { Users } from '@/components/icons';
import { formatDate, parseBackendDate } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';

const DAYS = [1, 2, 3, 4, 5, 6, 7, 14, 21, 28];

export interface RetentionProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  days?: number[];
}

export function Retention({ websiteId, days = DAYS, startDate, endDate }: RetentionProps) {
  const { t, labels } = useMessages();
  const theme = useTheme2();
  const { locale } = useLocale();
  const { data, error, isLoading } = useRetentionQuery({
    websiteId,
    startDate,
    endDate,
  });

  const { rows, maxPercentage } = useMemo(() => {
    if (!data?.length) {
      return { rows: [], maxPercentage: 0 };
    }

    const byDate = new Map<string, Map<number, any>>();
    const cohorts: Array<{ date: string; visitors: number }> = [];

    for (const row of data as Array<{
      date: string;
      visitors: number;
      day: number;
      percentage?: number;
    }>) {
      if (row.day === 0) {
        cohorts.push({ date: row.date, visitors: row.visitors });
      }
      let bucket = byDate.get(row.date);
      if (!bucket) {
        bucket = new Map();
        byDate.set(row.date, bucket);
      }
      bucket.set(row.day, row);
    }

    let max = 0;
    const computedRows = cohorts.map(({ date, visitors }) => {
      const parsedDate = parseBackendDate(date);
      const maxDay = differenceInCalendarDays(endDate, parsedDate);
      const bucket = byDate.get(date);
      const percentages = new Map<number, number>();

      for (const day of days) {
        const percentage = bucket?.get(day)?.percentage;
        if (percentage != null) {
          percentages.set(day, Number(percentage));
          if (day <= maxDay && Number(percentage) > max) {
            max = Number(percentage);
          }
        }
      }

      return { date, parsedDate, maxDay, visitors, percentages };
    });

    return { rows: computedRows, maxPercentage: max };
  }, [data, days, endDate]);

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      {data && (
        <Panel allowFullscreen minHeight="320px" maxHeight="900px">
          <div style={{ overflow: 'auto' }}>
            <Box paddingY={3} paddingX={{ xs: 1.5, md: 3 }} width="max-content">
              <table
                aria-label={t(labels.cohort)}
                style={{ borderCollapse: 'separate', borderSpacing: 4, textAlign: 'center' }}
              >
                <thead>
                  <tr style={{ height: 50 }}>
                    <th scope="col" style={{ width: 120 }}>
                      {t(labels.cohort)}
                    </th>
                    {days.map(n => (
                      <th key={n} scope="col" style={{ width: 100, whiteSpace: 'nowrap' }}>
                        {t(labels.day)} {n}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ date, parsedDate, maxDay, visitors, percentages }) => (
                    <tr key={date}>
                      <th scope="row" style={{ textAlign: 'start' }}>
                        {formatDate(parsedDate, 'PP', locale)}
                        <Stack gap={1.5} alignItems="center">
                          <Users size={16} aria-hidden />
                          {formatLongNumber(visitors)}
                        </Stack>
                      </th>
                      {days.map(day => {
                        if (day > maxDay) return null;
                        const percentage = percentages.get(day);
                        // Square root keeps later days visible; cap the tint for readable labels.
                        const tint =
                          percentage && maxPercentage
                            ? Math.round(Math.sqrt(percentage / maxPercentage) * 60)
                            : 0;
                        return (
                          <td
                            key={day}
                            style={{
                              height: 100,
                              borderRadius: theme.shape.radius.default,
                              backgroundColor: `color-mix(in srgb, ${theme.colors.primary.main} ${tint}%, ${theme.colors.background.secondary})`,
                            }}
                          >
                            {percentage ? `${percentage.toFixed(2)}%` : ''}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Box>
          </div>
        </Panel>
      )}
    </LoadingPanel>
  );
}
