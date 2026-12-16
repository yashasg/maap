'use client';
import { PixelControls } from '@/app/(main)/pixels/[pixelId]/PixelControls';
import { PixelHeader } from '@/app/(main)/pixels/[pixelId]/PixelHeader';
import { PixelMetricsBar } from '@/app/(main)/pixels/[pixelId]/PixelMetricsBar';
import { PixelPanels } from '@/app/(main)/pixels/[pixelId]/PixelPanels';
import { PixelProvider } from '@/app/(main)/pixels/PixelProvider';
import { ExpandedViewModal } from '@/app/(main)/websites/[websiteId]/ExpandedViewModal';
import { WebsiteChart } from '@/app/(main)/websites/[websiteId]/WebsiteChart';
import { PageBody } from '@/components/common/PageBody';
import { Panel } from '@/components/common/Panel';

const excludedIds = ['path', 'fullPath', 'entry', 'exit', 'title', 'language', 'screen', 'event'];

export function PixelPage({
  pixelId,
  showHeaderActions = true,
}: {
  pixelId: string;
  showHeaderActions?: boolean;
}) {
  return (
    <PixelProvider pixelId={pixelId}>
      <div style={{ display: 'grid', width: '100%', height: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', margin: 8 }}>
          <PageBody gap>
            <PixelHeader showActions={showHeaderActions} />
            <PixelControls pixelId={pixelId} />
            <PixelMetricsBar pixelId={pixelId} showChange={true} />
            <Panel>
              <WebsiteChart websiteId={pixelId} allowBarDrill={true} />
            </Panel>
            <PixelPanels pixelId={pixelId} />
          </PageBody>
          <ExpandedViewModal websiteId={pixelId} excludedIds={excludedIds} />
        </div>
      </div>
    </PixelProvider>
  );
}
