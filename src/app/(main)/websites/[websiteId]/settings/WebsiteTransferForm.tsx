import { Button, Combobox, Field, Stack, Text } from '@grafana/ui';
import { useState } from 'react';
import {
  useLoginQuery,
  useMessages,
  useUpdateQuery,
  useUserTeamsQuery,
  useWebsite,
} from '@/components/hooks';
import { ROLES } from '@/lib/constants';

export function WebsiteTransferForm({
  websiteId,
  onSave,
  onClose,
}: {
  websiteId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { user } = useLoginQuery();
  const website = useWebsite();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutate, error, isPending } = useUpdateQuery(`/websites/${websiteId}/transfer`);
  const { data: teams, isLoading, error: teamsError } = useUserTeamsQuery(user.id);
  const isTeamWebsite = !!website?.teamId;

  const items =
    teams?.data?.filter(({ members }) =>
      members.some(
        ({ role, userId }) =>
          [ROLES.teamOwner, ROLES.teamManager].includes(role) && userId === user.id,
      ),
    ) || [];

  const [teamId, setTeamId] = useState('');
  const canSubmit = !isPending && (isTeamWebsite || items.some(item => item.id === teamId));
  const submit = () => {
    if (!canSubmit) return;
    mutate(
      {
        userId: website.teamId ? user.id : undefined,
        teamId: website.userId ? teamId : undefined,
      },
      {
        onSuccess: async () => {
          onSave?.();
          onClose?.();
        },
      },
    );
  };

  if (isLoading) return <progress aria-label={t(labels.loading)} />;
  if (!isTeamWebsite && teamsError) return <div role="alert">{getErrorMessage(teamsError)}</div>;
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        submit();
      }}
    >
      <Stack direction="column" gap={2}>
        {error && <div role="alert">{getErrorMessage(error)}</div>}
        <Text>
          {t(
            isTeamWebsite ? messages.transferTeamWebsiteToUser : messages.transferUserWebsiteToTeam,
          )}
        </Text>
        {!isTeamWebsite && (
          <Field label={t(labels.team)} noMargin>
            <Combobox
              value={teamId || null}
              options={items.map(({ id, name }) => ({ value: id, label: name }))}
              onChange={({ value }) => setTeamId(value)}
            />
          </Field>
        )}
        <Stack justifyContent="flex-end" gap={1.5}>
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            {t(labels.cancel)}
          </Button>
          <Button type="submit" data-test="button-submit" disabled={!canSubmit}>
            {t(labels.transfer)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
