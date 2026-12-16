import { Tooltip } from '@grafana/ui';
import { addHours, format, startOfDay } from 'date-fns';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useLocale, useMessages, useWeeklyTrafficQuery } from '@/components/hooks';
import { TIME_FORMATS } from '@/lib/constants';
import { getDayOfWeekAsDate } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';

export function WeeklyTraffic({ websiteId }: { websiteId: string }) {
  const { data, isLoading, error } = useWeeklyTrafficQuery(websiteId);
  const { dateLocale, timeFormat } = useLocale();
  const { labels, t } = useMessages();
  const { weekStartsOn } = dateLocale.options;
  const daysOfWeek = Array(7)
    .fill(weekStartsOn)
    .map((d, i) => (d + i) % 7);

  const max = Math.max(1, ...(data?.flat() ?? []));
  const today = startOfDay(new Date());

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      {data && (
        <table style={{ width: '100%', tableLayout: 'fixed', textAlign: 'center' }}>
          <thead>
            <tr>
              <th />
              {daysOfWeek.map(day => (
                <th key={day} scope="col" style={{ paddingBottom: 10 }}>
                  {format(getDayOfWeekAsDate(day), 'EEE', { locale: dateLocale })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 24 }, (_, hour) => (
              <tr key={hour}>
                <th
                  scope="row"
                  style={{
                    textAlign: 'end',
                    color: 'var(--gf-text-secondary)',
                    fontWeight: 400,
                    lineHeight: '20px',
                  }}
                >
                  {format(addHours(today, hour), timeFormat === TIME_FORMATS.h24 ? 'H' : 'haaa', {
                    locale: dateLocale,
                  })}
                </th>
                {daysOfWeek.map(day => {
                  const count = data[day]?.[hour];
                  if (count == null) return <td key={day} />;
                  const pct = count / max;
                  const label = `${t(labels.visitors)}: ${formatLongNumber(count)}`;
                  const cell = (
                    <span
                      role="img"
                      aria-label={label}
                      tabIndex={count > 0 ? 0 : undefined}
                      style={{
                        display: 'block',
                        margin: 'auto',
                        background: 'var(--gf-background-secondary)',
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                      }}
                    >
                      <span
                        style={{
                          display: 'block',
                          width: '100%',
                          height: '100%',
                          borderRadius: 'inherit',
                          background: 'var(--gf-primary-main)',
                          opacity: pct,
                          transform: `scale(${pct})`,
                        }}
                      />
                    </span>
                  );
                  return (
                    <td key={day}>
                      {count > 0 ? (
                        <Tooltip content={label} placement="right">
                          {cell}
                        </Tooltip>
                      ) : (
                        cell
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </LoadingPanel>
  );
}
