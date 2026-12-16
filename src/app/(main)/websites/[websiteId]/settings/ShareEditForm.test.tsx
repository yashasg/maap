import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { ShareEditForm } from './ShareEditForm';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();
  return {
    ...actual,
    useConfig: () => ({ cloudMode: false }),
    useApi: () => ({ ...actual.useApi(), get, post }),
  };
});

test('a failed share load cannot submit default permissions over existing permissions', async () => {
  get.mockRejectedValueOnce(new Error('Could not load share'));
  render(<ShareEditForm shareId="unavailable" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load share');
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

test('new shares use the active site, system theme and only overview and events by default', async () => {
  const { user } = render(<ShareEditForm websiteId="site" />);
  expect(screen.getByRole('button', { name: 'System', pressed: true })).toBeVisible();
  expect(screen.getByRole('checkbox', { name: 'Overview' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Events' })).toBeChecked();
  await user.type(screen.getByLabelText('Name'), 'Report');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/websites/site/shares', {
      name: 'Report',
      parameters: expect.objectContaining({
        overview: true,
        events: true,
        sessions: false,
        theme: undefined,
        allowFilter: true,
      }),
    }),
  );
});

test('editing a share preserves its slug and disabled sections and requires at least one section', async () => {
  get.mockResolvedValue({
    name: 'Public',
    slug: 'public',
    parameters: { overview: false, events: true, allowFilter: false, theme: 'dark' },
  });
  const { user } = render(<ShareEditForm shareId="example" />);
  const events = await screen.findByRole('checkbox', { name: 'Events' });
  const save = screen.getByRole('button', { name: 'Save' });
  expect(screen.getByRole('checkbox', { name: 'Overview' })).not.toBeChecked();
  await user.click(events);
  expect(save).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: 'Sessions' }));
  await user.click(save);
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/share/id/example', {
      name: 'Public',
      slug: 'public',
      parameters: expect.objectContaining({
        overview: false,
        events: false,
        sessions: true,
        allowFilter: false,
        theme: 'dark',
      }),
    }),
  );
});
