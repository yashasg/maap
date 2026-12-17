import { Button, Stack } from '@grafana/ui';
import { useRef } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useEventDataQuery, useMessages } from '@/components/hooks';
import { getDisplayValue } from '@/lib/data';

export function EventData({ websiteId, eventId }: { websiteId: string; eventId: string }) {
  const { t, labels, messages } = useMessages();
  const properties = useRef<HTMLDivElement>(null);
  const { data, isLoading, error, isFetching, refetch } = useEventDataQuery(websiteId, eventId);

  return (
    <div
      role="group"
      ref={properties}
      tabIndex={-1}
      aria-label={t(labels.properties)}
      aria-busy={isFetching}
    >
      {error ? (
        <Stack alignItems="center" wrap gap={1}>
          <span role="alert">{t('appReportsNav.event-properties-error')}</span>
          <Button
            variant="secondary"
            disabled={isFetching}
            onClick={() => {
              properties.current?.focus({ preventScroll: true });
              void refetch();
            }}
          >
            {t('appReportsNav.retry')}
          </Button>
        </Stack>
      ) : (
        <LoadingPanel
          data={data}
          isLoading={isLoading}
          renderEmpty={() => <span role="status">{t(messages.noEventData)}</span>}
        >
          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 20,
              overflowWrap: 'anywhere',
            }}
          >
            {data?.map(row => {
              return (
                <div key={row.dataKey}>
                  <dt style={{ fontWeight: 500 }}>{row.dataKey}</dt>
                  <dd>{getDisplayValue(row)}</dd>
                </div>
              );
            })}
          </dl>
        </LoadingPanel>
      )}
    </div>
  );
}
