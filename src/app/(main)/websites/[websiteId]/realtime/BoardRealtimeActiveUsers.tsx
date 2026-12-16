import { Stack, Text } from '@grafana/ui';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useActiveUsersQuery, useMessages } from '@/components/hooks';
import { REALTIME_INTERVAL } from '@/lib/constants';

export function BoardRealtimeActiveUsers({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { data, isLoading, error } = useActiveUsersQuery(websiteId, {
    refetchInterval: REALTIME_INTERVAL,
  });
  const count = data?.visitors ?? 0;

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error} minHeight="136px">
      <Stack direction="column" alignItems="center" justifyContent="center" height="100%">
        <Text variant="h1" weight="bold">
          {count}
        </Text>
        <Text variant="bodySmall" color="secondary">
          {t(labels.online)}
        </Text>
      </Stack>
    </LoadingPanel>
  );
}
