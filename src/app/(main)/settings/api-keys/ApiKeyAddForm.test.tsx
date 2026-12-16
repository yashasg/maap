import { expect, test, vi } from 'vitest';
import { render, screen, userEvent, waitFor } from '@/test/render';
import { ApiKeyAddButton } from './ApiKeyAddButton';
import { ApiKeyAddForm } from './ApiKeyAddForm';

const mockMutateAsync = vi.fn();

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useUpdateQuery: () => ({ mutateAsync: mockMutateAsync, error: null, isPending: false }),
  };
});

test('opens a single create dialog and returns focus on Escape', async () => {
  const { user } = render(<ApiKeyAddButton />);
  const trigger = screen.getByRole('button', { name: 'Create API key' });
  await user.click(trigger);
  expect(screen.getByRole('dialog', { name: 'Create API key' })).toBeInTheDocument();
  expect(screen.getByLabelText('Name')).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
});

test('shows the generated API key once after creation and calls onSave', async () => {
  mockMutateAsync.mockImplementation(async (data, { onSuccess }) => {
    await onSuccess({ id: 'key-1', name: data.name, key: 'umami_secretkey1234567890' });
  });
  const onSave = vi.fn();
  const onClose = vi.fn();

  render(<ApiKeyAddForm onSave={onSave} onClose={onClose} />);

  await userEvent.type(await screen.findByLabelText('Name'), 'MCP Server');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() =>
    expect(screen.getByDisplayValue('umami_secretkey1234567890')).toBeInTheDocument(),
  );
  expect(onSave).toHaveBeenCalledTimes(1);

  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
