'use client';
import { Button, Modal, Stack, Switch, Text } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { TypeConfirmationForm } from '@/components/common/TypeConfirmationForm';
import {
  useDeleteQuery,
  useMessages,
  useTwoFactorStatusQuery,
  useTwoFactorUserStatusQuery,
  useUpdateQuery,
  useUserQuery,
} from '@/components/hooks';

const CONFIRM_VALUE = 'RESET';

export function UserTwoFactorSettings({ userId }: { userId: string }) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const queryClient = useQueryClient();
  const [showReset, setShowReset] = useState(false);

  const { data: globalStatus } = useTwoFactorStatusQuery(true);
  const isConfigured = globalStatus?.isConfigured;
  const isGlobalRequired = globalStatus?.globalRequired ?? false;
  const showConfigurationError = isConfigured === false;

  const { data: userTfaData } = useTwoFactorUserStatusQuery(userId);
  const { data: userData } = useUserQuery(userId);

  const {
    mutate: setUserRequired,
    isPending,
    error,
  } = useUpdateQuery(`/admin/users/${userId}/2fa`);
  const {
    mutateAsync: resetUserTwoFactor,
    isPending: isResetting,
    error: resetError,
  } = useDeleteQuery(`/admin/users/${userId}/2fa`);

  const twoFactorEnabled = !!(userTfaData as any)?.isEnabled;
  const twoFactorRequired = !!(userData as any)?.twoFactorRequired;

  const handleToggle = (value: boolean) => {
    setUserRequired(
      { required: value },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users', { userId }] }) },
    );
  };

  const isToggleDisabled = isGlobalRequired || (!isConfigured && !twoFactorRequired);
  const handleReset = async () => {
    await resetUserTwoFactor(null, {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: ['user-2fa-status', userId] });
        setShowReset(false);
      },
    });
  };

  return (
    <>
      <Stack direction="column" gap={3}>
        <Stack alignItems="center" gap={1.5}>
          <Text weight="bold">{t(labels.twoFactorAuth)}</Text>
          <Badge variant={twoFactorEnabled ? 'good' : 'gray'}>
            {twoFactorEnabled ? t(labels.twoFactorActive) : t(labels.twoFactorStatusNotConfigured)}
          </Badge>
        </Stack>

        <Text variant="bodySmall" color="secondary">
          {t(messages.twoFactorRequireUserDescription)}
        </Text>

        {showConfigurationError && (
          <Text variant="bodySmall" color="secondary">
            {t(messages.twoFactorErrorNotConfigured)}
          </Text>
        )}

        <Stack alignItems="center" gap={1.5}>
          <Switch
            id="user-2fa"
            value={isGlobalRequired || twoFactorRequired}
            disabled={isPending || isToggleDisabled}
            onChange={event => handleToggle(event.currentTarget.checked)}
          />
          <label htmlFor="user-2fa">{t(labels.twoFactorRequireUser)}</label>
        </Stack>
        {isGlobalRequired && (
          <Text variant="bodySmall" color="secondary">
            {t(labels.twoFactorGlobalActiveTooltip)}
          </Text>
        )}
        {error && <p role="alert">{getErrorMessage(error)}</p>}

        {twoFactorEnabled && (
          <Stack direction="column" gap={1.5}>
            <Text weight="bold">{t(labels.twoFactorReset)}</Text>
            <Text variant="bodySmall" color="secondary">
              {t(messages.twoFactorResetDescription)}
            </Text>
            <Stack>
              <Button size="sm" variant="destructive" onClick={() => setShowReset(true)}>
                {t(labels.reset)}
              </Button>
            </Stack>
          </Stack>
        )}
      </Stack>

      <Modal
        isOpen={showReset}
        onDismiss={() => setShowReset(false)}
        title={t(labels.twoFactorReset)}
      >
        <TypeConfirmationForm
          confirmationValue={CONFIRM_VALUE}
          onConfirm={handleReset}
          onClose={() => setShowReset(false)}
          isLoading={isResetting}
          error={resetError}
          buttonLabel={t(labels.reset)}
          buttonVariant="danger"
        />
      </Modal>
    </>
  );
}
