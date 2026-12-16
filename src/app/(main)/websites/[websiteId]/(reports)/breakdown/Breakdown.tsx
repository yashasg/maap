import { Text } from '@grafana/ui';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { RecordsTable } from '@/components/common/RecordsTable';
import { useBreakdownQuery, useFields, useFormat, useMessages } from '@/components/hooks';
import { formatShortTime } from '@/lib/format';

export interface BreakdownProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  selectedFields: string[];
}

export function Breakdown({ websiteId, selectedFields = [], startDate, endDate }: BreakdownProps) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const { fields } = useFields();
  const { data, error, isLoading } = useBreakdownQuery(
    {
      websiteId,
      startDate,
      endDate,
      fields: selectedFields,
    },
    { enabled: !!selectedFields.length },
  );

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: '0',
          overflow: 'auto',
        }}
      >
        <RecordsTable
          data={data ?? []}
          style={{ tableLayout: 'fixed' }}
          columns={[
            ...selectedFields.map(field => {
              return {
                id: field,
                label: fields.find(f => f.name === field)?.label,
                width: 'minmax(120px, 1fr)',
                render: row => {
                  const value = formatValue(row[field], field);
                  return (
                    <Text truncate title={value}>
                      {value}
                    </Text>
                  );
                },
              };
            }),
            {
              id: 'visitors',
              label: t(labels.visitors),
              align: 'end',
              width: '120px',
              render: row => row?.visitors?.toLocaleString(),
            },
            {
              id: 'visits',
              label: t(labels.visits),
              align: 'end',
              width: '120px',
              render: row => row?.visits?.toLocaleString(),
            },
            {
              id: 'views',
              label: t(labels.views),
              align: 'end',
              width: '120px',
              render: row => row?.views?.toLocaleString(),
            },
            {
              id: 'bounceRate',
              label: t(labels.bounceRate),
              align: 'end',
              width: '120px',
              render: row => {
                const n = (Math.min(row?.visits, row?.bounces) / row?.visits) * 100;
                return `${Math.round(+n)}%`;
              },
            },
            {
              id: 'visitDuration',
              label: t(labels.visitDuration),
              align: 'end',
              width: '120px',
              render: row => {
                const n = row?.totaltime / row?.visits;
                return `${+n < 0 ? '-' : ''}${formatShortTime(Math.abs(~~n), ['m', 's'], ' ')}`;
              },
            },
          ]}
        />
      </div>
    </LoadingPanel>
  );
}
