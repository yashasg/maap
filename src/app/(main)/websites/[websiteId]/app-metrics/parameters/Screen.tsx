'use client';

import { Stack, Text } from '@grafana/ui';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { RecordsTable } from '@/components/common/RecordsTable';
import { usePropertyFieldsQuery } from '@/components/hooks';
import { DATA_TYPES } from '@/lib/constants';

interface ParameterField {
  propertyName: string;
  dataType: number;
}

interface ParameterRow extends ParameterField {
  id: string;
  type: string;
}

function getTypeLabel(dataType: number) {
  const type = DATA_TYPES[dataType as keyof typeof DATA_TYPES];

  return type ? `${type[0].toUpperCase()}${type.slice(1)}` : `Unknown (${dataType})`;
}

export function getParameterRows(data: unknown): ParameterRow[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const rows: ParameterRow[] = [];

  for (const item of data) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.propertyName !== 'string' ||
      !item.propertyName.trim() ||
      !Number.isInteger(item.dataType)
    ) {
      return null;
    }

    const propertyName = item.propertyName;
    const dataType = item.dataType;

    rows.push({
      id: `${propertyName}:${dataType}`,
      propertyName,
      dataType,
      type: getTypeLabel(dataType),
    });
  }

  return rows.sort(
    (left, right) =>
      left.propertyName.localeCompare(right.propertyName) || left.dataType - right.dataType,
  );
}

export default function ParametersScreen({ websiteId }: { websiteId: string }) {
  const { data, isLoading, isFetching, error } = usePropertyFieldsQuery(
    'event',
    websiteId,
    undefined,
  );
  const rows = data === undefined ? undefined : getParameterRows(data);
  const responseError =
    !isLoading && !isFetching && !error && (data === undefined || rows === null)
      ? new Error('Invalid parameter catalog response')
      : undefined;

  return (
    <Stack direction="column" gap={2} minWidth="0">
      <PageHeader
        title="Parameters"
        description="Parameters observed for this app in the selected date range."
        showBorder={false}
      />
      <Panel minWidth="0">
        <LoadingPanel
          data={rows}
          error={error || responseError}
          isLoading={isLoading}
          isFetching={isFetching}
          isEmpty={rows?.length === 0}
          minHeight="240px"
          renderEmpty={() => (
            <Empty message="No parameters were observed for this app in the selected date range." />
          )}
        >
          {rows && (
            <RecordsTable
              data={rows}
              getRowId={row => row.id}
              columns={[
                {
                  id: 'propertyName',
                  label: 'Name',
                  width: 'minmax(0, 1fr)',
                  render: (row: ParameterRow) => (
                    <span style={{ display: 'flex', minWidth: 0, fontFamily: 'monospace' }}>
                      <Text truncate title={row.propertyName}>
                        {row.propertyName}
                      </Text>
                    </span>
                  ),
                },
                {
                  id: 'type',
                  label: 'Type',
                  width: '112px',
                  render: (row: ParameterRow) => <Text color="secondary">{row.type}</Text>,
                },
              ]}
            />
          )}
        </LoadingPanel>
      </Panel>
    </Stack>
  );
}
