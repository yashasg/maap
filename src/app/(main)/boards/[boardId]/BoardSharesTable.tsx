import { Stack } from '@grafana/ui';
import { ShareDeleteButton } from '@/app/(main)/websites/[websiteId]/settings/ShareDeleteButton';
import { SharedSharesTable, type ShareRow } from '@/components/share/SharedSharesTable';
import { SimpleShareEditButton } from '@/components/share/SimpleShareEditButton';

export function BoardSharesTable({ data }: { data: ShareRow[] }) {
  return (
    <SharedSharesTable
      data={data}
      renderActions={({ id, slug }) => (
        <Stack gap={0}>
          <SimpleShareEditButton shareId={id} />
          <ShareDeleteButton shareId={id} slug={slug} />
        </Stack>
      )}
    />
  );
}
