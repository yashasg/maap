import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { SimpleShareEditForm } from './SimpleShareEditForm';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  touch: vi.fn(),
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useApi: () => ({ get: mocks.get, post: mocks.post }),
  useConfig: () => ({ cloudMode: false }),
  useModified: (key?: string) => (key ? { modified: 0 } : { touch: mocks.touch }),
}));

beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue({
    name: 'Existing share',
    slug: 'public-report',
    parameters: { allowFilter: true, theme: 'dark', retained: true },
  });
  mocks.post.mockReset().mockResolvedValue({});
  mocks.touch.mockReset();
});

test('loads and saves a share without changing its URL or unrelated settings', async () => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  const { user } = render(
    <SimpleShareEditForm shareId="share-1" onSave={onSave} onClose={onClose} />,
  );

  expect(await screen.findByDisplayValue(/\/share\/public-report$/)).toHaveAttribute('readonly');
  const name = await screen.findByRole('textbox', { name: /^Name\b/ });
  await user.clear(name);
  await user.type(name, 'Renamed share');
  await user.click(screen.getByRole('button', { name: 'Light' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(mocks.get).toHaveBeenCalledWith('/share/id/share-1');
  expect(mocks.post).toHaveBeenCalledWith('/share/id/share-1', {
    name: 'Renamed share',
    slug: 'public-report',
    parameters: { allowFilter: true, theme: 'light', retained: true },
  });
  expect(mocks.touch).toHaveBeenCalledWith('shares');
  expect(onSave).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
});

test('announces initial load failures without rendering a stale edit form', async () => {
  mocks.get.mockRejectedValueOnce(new Error('Unable to load share'));

  render(<SimpleShareEditForm shareId="missing-share" />);

  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load share');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(mocks.post).not.toHaveBeenCalled();
});
