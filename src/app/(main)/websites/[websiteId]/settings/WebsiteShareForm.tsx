import { Stack, Text } from '@grafana/ui';
import { Plus } from 'lucide-react';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useMessages, useWebsiteSharesQuery } from '@/components/hooks';
import { DialogButton } from '@/components/input/DialogButton';
import { ShareEditForm } from './ShareEditForm';
import { SharesTable } from './SharesTable';

export interface WebsiteShareFormProps {
  websiteId: string;
}

export function WebsiteShareForm({ websiteId }: WebsiteShareFormProps) {
  const { t, labels, messages } = useMessages();
  const { data, error, isLoading } = useWebsiteSharesQuery({ websiteId });

  const shares = data?.data || [];
  const hasShares = shares.length > 0;

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      <Stack direction="column" gap={2}>
        <Stack gap={0} justifyContent="space-between" alignItems="center">
          <Text element="h2">{t(labels.share)}</Text>
          <DialogButton
            icon={<Plus size={16} />}
            label={t(labels.add)}
            title={t(labels.share)}
            variant="primary"
            width="600px"
          >
            {({ close }) => <ShareEditForm websiteId={websiteId} onClose={close} />}
          </DialogButton>
        </Stack>
        {hasShares ? (
          <>
            <Text>{t(messages.shareUrl)}</Text>

            <SharesTable data={shares} />
          </>
        ) : (
          <Empty />
        )}
      </Stack>
    </LoadingPanel>
  );
}
