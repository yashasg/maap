'use client';
import { Stack, Switch, Text } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useConfig, useMessages, useTwoFactorStatusQuery } from '@/components/hooks';
import { TwoFactorDisableModal } from '@/components/modals/TwoFactorDisableModal';
import { TwoFactorSetupModal } from '@/components/modals/TwoFactorSetupModal';
import { PasswordChangeButton } from './PasswordChangeButton';

export function UserSecurityPage() {
  const { t, labels, messages } = useMessages();
  const { cloudMode } = useConfig();
  const { data: status, isLoading } = useTwoFactorStatusQuery(true);
  const queryClient = useQueryClient();
  const [showSetup, setShowSetup] = useState(false);
  const [showDisable, setShowDisable] = useState(false);

  const isEnabled = status?.isEnabled ?? false;
  const isRequired = status?.isRequired ?? false;
  const isConfigured = status?.isConfigured;
  const showConfigurationError = isConfigured === false;

  const handleToggle = (value: boolean) => {
    if (value) {
      setShowSetup(true);
    } else {
      setShowDisable(true);
    }
  };

  const handleSetupClose = () => {
    setShowSetup(false);
    queryClient.invalidateQueries({ queryKey: ['2fa-status'] });
  };

  const handleDisableSuccess = () => {
    setShowDisable(false);
    queryClient.invalidateQueries({ queryKey: ['2fa-status'] });
  };

  if (isLoading) return null;

  return (
    <PageBody>
      <Stack direction="column" gap={3}>
        <PageHeader title={t(labels.security)} />
        {!cloudMode && (
          <Panel>
            <Stack direction="column" gap={2}>
              <Stack alignItems="center" gap={1.5}>
                <Text weight="bold">{t(labels.password)}</Text>
              </Stack>
              <Stack>
                <PasswordChangeButton />
              </Stack>
            </Stack>
          </Panel>
        )}
        <Panel>
          <Stack direction="column" gap={2}>
            <Stack alignItems="center" gap={1.5}>
              <Text weight="bold">{t(labels.twoFactorAuth)}</Text>
              {isEnabled ? (
                <Badge variant="good">{t(labels.twoFactorActive)}</Badge>
              ) : (
                <Badge variant="gray">{t(labels.twoFactorStatusNotConfigured)}</Badge>
              )}
            </Stack>

            {showConfigurationError ? (
              <Text>{t(messages.twoFactorErrorNotConfigured)}</Text>
            ) : isEnabled ? (
              <Text>{t(messages.twoFactorActiveDescription)}</Text>
            ) : (
              <Text>{t(messages.twoFactorUserDescription)}</Text>
            )}

            {isConfigured === true && (
              <Stack alignItems="center" gap={1.5}>
                <Switch
                  id="account-2fa"
                  value={isEnabled}
                  disabled={isEnabled && isRequired}
                  onChange={event => handleToggle(event.currentTarget.checked)}
                />
                <label htmlFor="account-2fa">{t(labels.twoFactorEnable)}</label>
              </Stack>
            )}

            {isConfigured === true && isEnabled && isRequired && (
              <Text variant="bodySmall" color="secondary">
                {t(messages.twoFactorRequiredMessage)}
              </Text>
            )}
          </Stack>
        </Panel>
      </Stack>

      {showSetup && <TwoFactorSetupModal required={false} onClose={handleSetupClose} />}
      {showDisable && (
        <TwoFactorDisableModal
          onClose={() => setShowDisable(false)}
          onSuccess={handleDisableSuccess}
        />
      )}
    </PageBody>
  );
}
