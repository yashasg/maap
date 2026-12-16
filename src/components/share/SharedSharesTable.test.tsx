import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { SharedSharesTable } from './SharedSharesTable';

vi.mock('@/components/hooks', () => ({
  useMobile: () => ({ isMobile: true }),
  useConfig: () => ({ cloudMode: false }),
  useMessages: () => ({}),
}));

test('copies the full self-hosted URL on mobile when only the slug is shown', async () => {
  vi.stubEnv('basePath', '/analytics');
  try {
    const { user } = render(
      <SharedSharesTable
        data={[{ id: '1', name: 'Revenue', slug: 'public' }]}
        renderActions={() => null}
      />,
    );
    const url = `${window.location.origin}/analytics/share/public`;
    expect(screen.getByRole('link', { name: 'public' })).toHaveAttribute('href', url);
    await user.click(screen.getByRole('button', { name: 'Copy URL' }));
    expect(await navigator.clipboard.readText()).toBe(url);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  } finally {
    vi.unstubAllEnvs();
  }
});
