import { ShareDeleteButton } from '@/app/(main)/websites/[websiteId]/settings/ShareDeleteButton';
import { SharedSharesTable, type ShareRow } from './SharedSharesTable';
import { SimpleShareEditButton } from './SimpleShareEditButton';

export function SimpleSharesTable({ data }: { data: ShareRow[] }) {
  return (
    <SharedSharesTable
      data={data}
      renderActions={({ id, slug }) => (
        <>
          <SimpleShareEditButton shareId={id} />
          <ShareDeleteButton shareId={id} slug={slug} />
        </>
      )}
    />
  );
}
