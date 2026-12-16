import { useMemo } from 'react';
import { useMessages, useTeamMembersQuery, useUsersQuery } from '@/components/hooks';
import { type EntityPickerProps, EntitySelect } from './EntitySelect';

export function UserSelect({ teamId, value, ...props }: EntityPickerProps) {
  const { t, messages } = useMessages();
  const { data: users, isLoading: usersLoading } = useUsersQuery();
  const { data: teamMembers, isLoading: teamMembersLoading } = useTeamMembersQuery(teamId);

  const listItems = useMemo(() => {
    if (!users) {
      return [];
    }
    if (!teamId || !teamMembers) {
      return users.data;
    }
    const teamMemberIds = teamMembers.data.map(({ userId }) => userId);
    return users.data.filter(({ id }) => !teamMemberIds.includes(id));
  }, [users, teamMembers, teamId]);

  return (
    <EntitySelect
      {...props}
      selectedId={value}
      options={listItems.map(({ id, username }) => ({ id, name: username }))}
      isLoading={usersLoading || Boolean(teamId && teamMembersLoading)}
      emptyMessage={t(messages.noResultsFound)}
    />
  );
}
