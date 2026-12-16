import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { TeamEditForm } from './TeamEditForm';

const mutate = vi.fn();
vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useTeam: () => ({ id: 'team', name: 'Example', accessCode: 'original' }),
  useUpdateQuery: () => ({ mutate }),
}));

test('read-only settings hide the access code and save actions', () => {
  render(<TeamEditForm teamId="team" />);
  expect(screen.getByLabelText('Name')).toHaveAttribute('readonly');
  expect(screen.queryByDisplayValue('original')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
});

test('regenerating the team code changes the draft, not the server, until Save', async () => {
  const { user } = render(<TeamEditForm teamId="team" allowEdit showAccessCode />);
  await user.click(screen.getByRole('button', { name: 'Regenerate' }));
  expect(mutate).not.toHaveBeenCalled();
  const code = screen.getByDisplayValue<HTMLInputElement>(/^team_.{16}$/);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(mutate).toHaveBeenCalledWith(
    { id: 'team', name: 'Example', accessCode: code.value },
    expect.any(Object),
  );
});
