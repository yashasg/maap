'use client';
import { Stack, Switch, Text } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import {
  useMessages,
  useTeamQuery,
  useTwoFactorStatusQuery,
  useUpdateQuery,
} from '@/components/hooks';

export function TeamTwoFactorSettings({ teamId }: { teamId: string }) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const queryClient = useQueryClient();

  const { data: globalStatus } = useTwoFactorStatusQuery(true);
  const isConfigured = globalStatus?.isConfigured;
  const isGlobalRequired = globalStatus?.globalRequired ?? false;
  const showConfigurationError = isConfigured === false;

  const { data: teamData } = useTeamQuery(teamId);
  const {
    mutate: setTeamRequired,
    isPending,
    error,
  } = useUpdateQuery(`/admin/teams/${teamId}/2fa`);

  const twoFactorRequired = !!(teamData as any)?.twoFactorRequired;

  const handleToggle = (value: boolean) => {
    setTeamRequired(
      { required: value },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams', { teamId }] }) },
    );
  };

  const isToggleDisabled = isGlobalRequired || (!isConfigured && !twoFactorRequired);
  return (
    <Stack direction="column" gap={2}>
      <Text weight="bold">{t(labels.twoFactorAuth)}</Text>

      {showConfigurationError && (
        <Text variant="bodySmall" color="secondary">
          {t(messages.twoFactorErrorNotConfigured)}
        </Text>
      )}

      <Stack alignItems="center" gap={1.5}>
        <Switch
          id="team-2fa"
          value={isGlobalRequired || twoFactorRequired}
          disabled={isPending || isToggleDisabled}
          onChange={event => handleToggle(event.currentTarget.checked)}
        />
        <label htmlFor="team-2fa">{t(labels.twoFactorRequireTeam)}</label>
      </Stack>
      {isGlobalRequired && (
        <Text variant="bodySmall" color="secondary">
          {t(labels.twoFactorGlobalActiveTooltip)}
        </Text>
      )}
      {error && <p role="alert">{getErrorMessage(error)}</p>}

      <Text variant="bodySmall" color="secondary">
        {t(messages.twoFactorRequireTeamDescription)}
      </Text>
    </Stack>
  );
}
