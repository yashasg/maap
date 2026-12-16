import { Stack, Text } from '@grafana/ui';
import { Badge } from '@/components/common/Badge';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useSessionDataQuery } from '@/components/hooks';
import { DATA_TYPES } from '@/lib/constants';
import { getDisplayValue } from '@/lib/data';

export function SessionData({ websiteId, sessionId }: { websiteId: string; sessionId: string }) {
  const { data, isLoading, error } = useSessionDataQuery(websiteId, sessionId);

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      {!data?.length && <Empty />}
      <Stack direction="column" gap={3}>
        {data?.map(row => {
          return (
            <Stack direction="column" gap={0} key={row.dataKey}>
              <Text weight="medium">{row.dataKey}</Text>
              <Stack gap={1.5} alignItems="center">
                <Text>{getDisplayValue(row)}</Text>
                <Badge variant="gray" dot={false}>
                  {DATA_TYPES[row.dataType]}
                </Badge>
              </Stack>
            </Stack>
          );
        })}
      </Stack>
    </LoadingPanel>
  );
}
