import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { SimpleShareCreateForm } from './SimpleShareCreateForm';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  touch: vi.fn(),
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useApi: () => ({ post: mocks.post }),
  useModified: () => ({ touch: mocks.touch }),
}));

beforeEach(() => {
  mocks.post.mockReset().mockResolvedValue({});
  mocks.touch.mockReset();
});

test('creates a share with the existing parameter wire format', async () => {
  const onSave = vi.fn();
  const { user } = render(<SimpleShareCreateForm createPath="/share" onSave={onSave} />);
  const name = screen.getByRole('textbox', { name: /^Name\b/ });

  expect(name).toHaveFocus();
  await user.type(name, 'Public report');
  await user.click(screen.getByLabelText('Filters enabled'));
  await user.click(screen.getByRole('button', { name: 'Dark' }));
  await user.click(screen.getByRole('button', { name: 'Add' }));

  expect(mocks.post).toHaveBeenCalledWith('/share', {
    name: 'Public report',
    parameters: { allowFilter: false, theme: 'dark' },
  });
  expect(mocks.touch).toHaveBeenCalledWith('shares');
  expect(onSave).toHaveBeenCalledOnce();
});
