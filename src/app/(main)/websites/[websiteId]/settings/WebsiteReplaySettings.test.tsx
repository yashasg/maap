import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { WebsiteReplaySettings } from './WebsiteReplaySettings';

const save = vi.fn();
vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWebsite: () => ({
    replayConfig: { replayEnabled: true, sampleRate: 0.35, maskLevel: 'strict' },
  }),
  useSubscription: () => ({ cloudMode: false, isLoading: false }),
  useUpdateQuery: () => ({ mutateAsync: save, isPending: false }),
}));

test('a rejected toggle rolls back without changing the saved recording scope', async () => {
  save.mockRejectedValueOnce(new Error('offline'));
  const { user } = render(<WebsiteReplaySettings websiteId="site" />);
  const heatmaps = screen.getByRole('switch', { name: 'Heatmaps' });
  expect(screen.getByRole('switch', { name: 'Replays' })).toBeChecked();
  expect(heatmaps).not.toBeChecked();
  await user.click(heatmaps);
  expect(save).toHaveBeenCalledWith(
    {
      replayConfig: expect.objectContaining({
        heatmapEnabled: true,
        replayEnabled: true,
        sampleRate: 0.35,
        maskLevel: 'strict',
      }),
    },
    expect.any(Object),
  );
  await waitFor(() => expect(heatmaps).not.toBeChecked());
});
