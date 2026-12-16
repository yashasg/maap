import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useEventDataQuery } from '@/components/hooks';
import { getDisplayValue } from '@/lib/data';

export function EventData({ websiteId, eventId }: { websiteId: string; eventId: string }) {
  const { data, isLoading, error } = useEventDataQuery(websiteId, eventId);

  return (
    <LoadingPanel isLoading={isLoading} error={error}>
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
  );
}
