import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { LinkPanels } from './links/[linkId]/LinkPanels';
import { PixelPanels } from './pixels/[pixelId]/PixelPanels';

vi.mock('@/components/metrics/MetricsTable', () => ({
  MetricsTable: ({ websiteId, type }: { websiteId: string; type: string }) => (
    <div>
      {websiteId}:{type}
    </div>
  ),
}));
vi.mock('@/components/metrics/WorldMap', () => ({
  WorldMap: ({ websiteId }: { websiteId: string }) => <div>{websiteId}:map</div>,
}));

test.each(['link', 'pixel'])(
  'loads only active metrics and preserves independent %s selections',
  async id => {
    const { user } = render(
      id === 'link' ? <LinkPanels linkId={id} /> : <PixelPanels pixelId={id} />,
    );
    expect(screen.getByText(`${id}:referrer`)).toBeVisible();
    expect(screen.queryByText(`${id}:channel`)).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Channels' }));
    expect(screen.getByText(`${id}:channel`)).toBeVisible();
    expect(screen.getByText(`${id}:browser`)).toBeVisible();
    expect(screen.getByText(`${id}:country`)).toBeVisible();
    expect(screen.getByText(`${id}:map`)).toBeVisible();
  },
);
