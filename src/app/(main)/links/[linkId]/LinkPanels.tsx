import { EntityPanels } from '@/app/(main)/EntityPanels';

export function LinkPanels({ linkId }: { linkId: string }) {
  return <EntityPanels websiteId={linkId} />;
}
