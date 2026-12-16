import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { SavedDefinitionEditButton } from './SavedDefinitionEditButton';

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  touch: vi.fn(),
}));

vi.mock('@/components/hooks/queries/useDeleteQuery', () => ({
  useDeleteQuery: () => ({
    mutateAsync: mocks.mutateAsync,
    touch: mocks.touch,
  }),
}));

beforeEach(() => {
  mocks.mutateAsync.mockReset();
  mocks.touch.mockReset();
});

test('keeps edit close callbacks and invalidates the saved-definition cache after deletion', async () => {
  const onDelete = vi.fn();
  mocks.mutateAsync.mockImplementation(async (_body, options) => {
    await options.onSuccess();
  });
  const { user } = render(
    <SavedDefinitionEditButton
      id="goal-1"
      websiteId="website-1"
      name="Signup"
      type="goal"
      title="Edit goal"
      onDelete={onDelete}
    >
      {({ close }) => <button onClick={close}>Close editor</button>}
    </SavedDefinitionEditButton>,
  );

  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
  expect(await screen.findByRole('dialog', { name: 'Edit goal' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Close editor' }));
  expect(screen.queryByRole('dialog', { name: 'Edit goal' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
  await user.click(await screen.findByRole('button', { name: 'Delete' }));

  expect(mocks.mutateAsync).toHaveBeenCalledWith(null, expect.any(Object));
  expect(mocks.touch).toHaveBeenCalledWith('websites:goals');
  expect(onDelete).toHaveBeenCalledOnce();
});
