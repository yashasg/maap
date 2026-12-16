'use client';
import { Stack, Switch, Text } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useMessages, useTwoFactorStatusQuery, useUpdateQuery } from '@/components/hooks';

export function AdminSecurityPage() {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { data: status, isLoading } = useTwoFactorStatusQuery(true);
  const { mutate: setGlobal, isPending, error } = useUpdateQuery('/admin/2fa/global');
  const queryClient = useQueryClient();

  const isConfigured = status?.isConfigured;
  const isGlobalRequired = status?.globalRequired ?? false;
  const showConfigurationError = isConfigured === false;

  const handleToggle = (value: boolean) => {
    setGlobal(
      { required: value },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['2fa-status'] }) },
    );
  };

  if (isLoading) return null;

  return (
    <div style={{ display: 'grid', gap: 24, margin: 8 }}>
      <PageHeader title={t(labels.security)} />
      <Panel>
        <Stack direction="column" gap={2}>
          <Stack direction="column" gap={0.5}>
            <Text weight="bold">{t(labels.twoFactorAuth)}</Text>
            <Text>
              {showConfigurationError
                ? t(messages.twoFactorErrorNotConfigured)
                : t(messages.twoFactorAdminGlobalDescription)}
            </Text>
          </Stack>

          <Stack alignItems="center" gap={1.5}>
            <Switch
              id="global-2fa"
              value={isGlobalRequired}
              disabled={isPending || (!isConfigured && !isGlobalRequired)}
              onChange={event => handleToggle(event.currentTarget.checked)}
            />
            <label htmlFor="global-2fa">{t(labels.twoFactorRequireGlobal)}</label>
          </Stack>
          {error && <p role="alert">{getErrorMessage(error)}</p>}

          {isConfigured === true && isGlobalRequired && (
            <Text variant="bodySmall" color="secondary">
              {t(messages.twoFactorOverrideNote)}
            </Text>
          )}
        </Stack>
      </Panel>
    </div>
  );
}
