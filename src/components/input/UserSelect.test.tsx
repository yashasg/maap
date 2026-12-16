import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { UserSelect } from './UserSelect';

const mocks = vi.hoisted(() => ({
  teamMembers: vi.fn(),
}));

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    messages: { noResultsFound: 'No results found' },
  }),
  useUsersQuery: () => ({
    data: {
      data: [
        { id: 'user-1', username: 'alice' },
        { id: 'user-2', username: 'bob' },
      ],
    },
    isLoading: false,
  }),
  useTeamMembersQuery: (teamId?: string) => {
    mocks.teamMembers(teamId);
    return {
      data: { data: teamId ? [{ userId: 'user-1' }] : [] },
      isLoading: false,
    };
  },
}));

test('excludes existing team members, displays the selection, and returns the user ID', async () => {
  const onChange = vi.fn();
  const { user } = render(<UserSelect teamId="team-1" value="user-2" onChange={onChange} />);

  expect(mocks.teamMembers).toHaveBeenCalledWith('team-1');
  expect(await screen.findByText('bob')).toBeVisible();

  await user.click(screen.getByRole('combobox'));
  expect(screen.queryByRole('option', { name: 'alice' })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'bob' }));
  expect(onChange).toHaveBeenCalledWith('user-2');
});
