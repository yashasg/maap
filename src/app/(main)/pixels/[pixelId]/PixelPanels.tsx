import { EntityPanels } from '@/app/(main)/EntityPanels';

export function PixelPanels({ pixelId }: { pixelId: string }) {
  return <EntityPanels websiteId={pixelId} />;
}
