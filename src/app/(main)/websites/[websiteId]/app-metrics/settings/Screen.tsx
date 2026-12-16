'use client';

import { Button, Field, getInputStyles, Input, Modal, Stack, Text, useTheme2 } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { WebsiteDeleteForm } from '@/app/(main)/websites/[websiteId]/settings/WebsiteDeleteForm';
import {
  detectPlatform,
  PLATFORM_DOMAINS,
  PLATFORM_STORE_PLACEHOLDERS,
} from '@/app/(main)/websites/WebsiteAddForm';
import {
  useApi,
  useAppSettingsMutation,
  useAppSettingsQuery,
  useMessages,
  useNavigation,
  useUpdateQuery,
  useWebsite,
} from '@/components/hooks';
import { useToast } from '@/components/hooks/useToast';
import { APP_COLOR_PALETTES, type AppColorScheme, DEFAULT_APP_SETTINGS } from '@/lib/app-settings';
import { normalizeBrowserOrigin } from '@/lib/browser-origin';
import { DOMAIN_REGEX } from '@/lib/constants';
import type { ApiError } from '@/lib/types';
import styles from './Screen.module.css';

type Platform = 'ios' | 'macos' | 'android' | 'website';

function SettingSection({
  title,
  description,
  children,
  danger,
}: {
  title: string;
  description: string;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <section className={`${styles.section} ${danger ? styles.dangerSection : ''}`}>
      <div className={styles.sectionIntro}>
        <Text element="h2" variant="h5">
          {title}
        </Text>
        <Text color="secondary">{description}</Text>
      </div>
      <div className={styles.sectionContent}>{children}</div>
    </section>
  );
}

function ColorPreview({ scheme }: { scheme: AppColorScheme }) {
  return (
    <div className={styles.swatches} aria-label={`${scheme} color palette`}>
      {APP_COLOR_PALETTES[scheme].map(color => (
        <span key={color} style={{ backgroundColor: color }} />
      ))}
    </div>
  );
}

type BrowserOrigins = { origins: string[] };

function BrowserOriginEditor({ websiteId, canWrite }: { websiteId: string; canWrite: boolean }) {
  const { get, post, useQuery, useMutation } = useApi();
  const client = useQueryClient();
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();
  const path = `/websites/${websiteId}/browser-origins`;
  const queryKey = ['browser-origins', websiteId];
  const query = useQuery<BrowserOrigins, ApiError>({
    queryKey,
    queryFn: () => get(path),
    enabled: canWrite,
    gcTime: 0,
  });
  const [draft, setDraft] = useState<string[] | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const save = useMutation<BrowserOrigins, ApiError, string[]>({
    mutationFn: origins => post(path, { origins }),
    onSuccess: data => {
      client.setQueryData(queryKey, data);
      setDraft(null);
      setValue('');
      toast(t(messages.saved));
    },
  });

  if (!canWrite || query.error?.code === 'forbidden' || save.error?.code === 'forbidden') {
    return <Text color="secondary">Only the app or team owner can manage browser origins.</Text>;
  }
  if (query.error) {
    return (
      <div role="alert">
        <p>Could not load browser origins.</p>
        <Button onClick={() => query.refetch()}>Try again</Button>
      </div>
    );
  }
  if (!query.data) return <progress aria-label="Loading browser origins" />;

  const origins = draft ?? query.data.origins;
  const saved = new Set(query.data.origins);
  const changed =
    !!value.trim() || origins.length !== saved.size || origins.some(origin => !saved.has(origin));
  const apply = (persist: boolean) => {
    let next = origins;
    if (value.trim()) {
      const origin = normalizeBrowserOrigin(value);
      if (!origin || origins.includes(origin)) {
        setError(
          origin
            ? 'This origin is already listed.'
            : 'Use only the protocol, host and optional port, like https://example.com:8443.',
        );
        input.current?.focus();
        return;
      }
      next = [...origins, origin];
    }
    if (persist) {
      save.mutate(next);
    } else {
      setDraft(next);
      setValue('');
      input.current?.focus();
    }
  };

  return (
    <form
      aria-label="Allowed browser origins"
      onSubmit={event => {
        event.preventDefault();
        if (value.trim() && !save.isPending) apply(false);
      }}
    >
      <Stack direction="column" gap={2}>
        <div className={styles.originRow}>
          <Field label="Browser origin" noMargin>
            <Input
              ref={input}
              placeholder="https://example.com"
              autoComplete="off"
              autoCapitalize="none"
              dir="ltr"
              spellCheck={false}
              inputMode="url"
              value={value}
              disabled={save.isPending}
              onChange={event => {
                setValue(event.currentTarget.value);
                setError('');
              }}
              aria-invalid={!!error}
              aria-describedby={error ? 'origin-error' : undefined}
            />
          </Field>
          <Button type="submit" disabled={!value.trim() || save.isPending}>
            Add
          </Button>
        </div>
        {error && (
          <div role="alert" id="origin-error" className={styles.originError}>
            {error}
          </div>
        )}
        <div aria-live="polite">
          {origins.length ? (
            <ul className={styles.origins}>
              {origins.map(origin => (
                <li key={origin} className={styles.originRow}>
                  <bdi dir="ltr">{origin}</bdi>
                  <Button
                    aria-label={`Remove ${origin}`}
                    variant="secondary"
                    disabled={save.isPending}
                    onClick={() => {
                      setDraft(origins.filter(item => item !== origin));
                      setError('');
                      input.current?.focus();
                    }}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <Text color="secondary">No browser origins listed.</Text>
          )}
        </div>
        {save.error && (
          <div role="alert" className={styles.originError}>
            Could not save browser origins. Check your access and try again.
          </div>
        )}
        <Stack justifyContent="flex-end" wrap>
          <Button
            variant="secondary"
            disabled={save.isPending}
            onClick={() => {
              setDraft(null);
              setValue('');
              setError('');
              save.reset();
            }}
          >
            {t(labels.cancel)}
          </Button>
          <Button disabled={save.isPending || !changed || !!error} onClick={() => apply(true)}>
            Save origins
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}

export default function Screen({ websiteId }: { websiteId: string }) {
  return <Settings key={websiteId} websiteId={websiteId} />;
}

function Settings({ websiteId }: { websiteId: string }) {
  const website = useWebsite();
  const settingsQuery = useAppSettingsQuery(websiteId);
  const settingsMutation = useAppSettingsMutation(websiteId);
  const websiteMutation = useUpdateQuery(`/websites/${websiteId}`);
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { router, renderUrl } = useNavigation();
  const { toast } = useToast();
  const [deleting, setDeleting] = useState(false);
  const id = useId();
  const input = getInputStyles({ theme: useTheme2() }).input;

  const settings = settingsQuery.data ?? {
    websiteId,
    ...DEFAULT_APP_SETTINGS,
    canWrite: false,
  };
  const canManage = settings.canWrite;
  const platform = detectPlatform(website?.domain);
  const initialDomain = Object.values(PLATFORM_DOMAINS).includes(website?.domain)
    ? ''
    : (website?.domain ?? '');

  const nameForm = useForm({ values: { name: website?.name ?? '' } });
  const preferences = useForm({
    values: {
      overviewLayout: settings.overviewLayout,
      colorScheme: settings.colorScheme,
      revenueDisplayMode: settings.revenueDisplayMode,
    },
  });
  const info = useForm<{ platform: Platform; domain: string }>({
    values: { platform, domain: initialDomain },
  });
  const selectedPlatform = info.watch('platform');
  const isWebsite = selectedPlatform === 'website';
  const websiteDisabled = !canManage || websiteMutation.isPending;
  const preferencesDisabled = !canManage || settingsMutation.isPending;
  const saveWebsite = (data: Record<string, string>, onSuccess?: () => void) => {
    if (!canManage) return;

    websiteMutation.mutate(data, {
      onSuccess: () => {
        toast(t(messages.saved));
        websiteMutation.touch('websites');
        websiteMutation.touch(`website:${websiteId}`);
        onSuccess?.();
      },
    });
  };

  const handlePreferencesSubmit = (data: typeof DEFAULT_APP_SETTINGS) => {
    if (!canManage) return;

    settingsMutation.mutate(data, {
      onSuccess: () => {
        toast(t(messages.saved));
        settingsMutation.touch(`app-settings:${websiteId}`);
        preferences.reset(data);
      },
    });
  };

  const handleAppInfoSubmit = ({
    platform: selectedPlatform,
    domain,
  }: {
    platform: Platform;
    domain: string;
  }) => {
    const trimmedDomain = domain?.trim();
    const nextDomain = trimmedDomain || PLATFORM_DOMAINS[selectedPlatform] || website?.domain || '';

    saveWebsite({ domain: nextDomain }, () => {
      info.reset({ platform: selectedPlatform, domain: trimmedDomain });
      if (selectedPlatform === 'website') {
        router.push(renderUrl(`/websites/${websiteId}`));
      }
    });
  };

  const handleDelete = () => {
    websiteMutation.touch('websites');
    router.push(renderUrl('/websites'));
  };

  if (settingsQuery.isLoading) {
    return (
      <main className={styles.screen}>
        <div className={styles.header}>
          <Text element="h1" variant="h3">
            App Settings
          </Text>
          <Text color="secondary">Loading settings for this app.</Text>
        </div>
        <progress aria-label="Loading settings" />
      </main>
    );
  }

  if (settingsQuery.error) {
    return (
      <main className={styles.screen}>
        <div className={styles.header}>
          <Text element="h1" variant="h3">
            App Settings
          </Text>
        </div>
        <div role="alert">
          <p>{getErrorMessage(settingsQuery.error)}</p>
          <Button onClick={() => settingsQuery.refetch()}>Try again</Button>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.screen}>
      <div className={styles.header}>
        <Text element="h1" variant="h3">
          App Settings
        </Text>
        <Text color="secondary">
          Configure the selected app. Changes apply only to this app and are checked against your
          access before they are saved.
        </Text>
      </div>

      {!canManage && (
        <div className={styles.readOnlyNotice} role="status">
          <Text weight="bold">Read-only access</Text>
          <Text color="secondary">
            You can review these settings, but your role cannot change or delete this app.
          </Text>
        </div>
      )}

      <form
        aria-label="App name"
        onSubmit={nameForm.handleSubmit(data => saveWebsite(data, () => nameForm.reset(data)))}
      >
        {websiteMutation.error && websiteMutation.variables?.name !== undefined && (
          <div role="alert">{getErrorMessage(websiteMutation.error)}</div>
        )}
        <SettingSection title="Name" description="Use this field to rename your app.">
          <Stack direction="column" gap={2}>
            <Field
              label="App name"
              invalid={!!nameForm.formState.errors.name}
              error={nameForm.formState.errors.name?.message}
              noMargin
            >
              <Input
                data-test="settings-name"
                autoComplete="off"
                readOnly={!canManage}
                {...nameForm.register('name', { required: t(labels.required) })}
              />
            </Field>
            <Stack justifyContent="flex-end" wrap>
              <Button
                variant="secondary"
                disabled={websiteDisabled}
                onClick={() => nameForm.reset()}
              >
                {t(labels.cancel)}
              </Button>
              <Button type="submit" data-test="settings-save-name" disabled={websiteDisabled}>
                Save name
              </Button>
            </Stack>
          </Stack>
        </SettingSection>
      </form>

      <form aria-label="Preferences" onSubmit={preferences.handleSubmit(handlePreferencesSubmit)}>
        {settingsMutation.error && (
          <div role="alert">{getErrorMessage(settingsMutation.error)}</div>
        )}
        <SettingSection
          title="Overview Layout"
          description="Choose whether Overview presents application or website-oriented data."
        >
          <Field label="Layout" htmlFor={`${id}-overviewLayout`} noMargin>
            <select
              className={input}
              id={`${id}-overviewLayout`}
              data-test="settings-overview-layout"
              disabled={!canManage}
              {...preferences.register('overviewLayout', { required: t(labels.required) })}
            >
              <option value="application">Display application related data</option>
              <option value="website">Show data for a blog or static website</option>
            </select>
          </Field>
        </SettingSection>

        <SettingSection
          title="Color Scheme"
          description="Choose the shared report palette for this app."
        >
          <Stack direction="column" gap={1.5}>
            <Field label="Color scheme" htmlFor={`${id}-colorScheme`} noMargin>
              <select
                className={input}
                id={`${id}-colorScheme`}
                data-test="settings-color-scheme"
                disabled={!canManage}
                {...preferences.register('colorScheme', { required: t(labels.required) })}
              >
                <option value="default">Default</option>
                <option value="vibrant">Vibrant</option>
                <option value="high-contrast">High Contrast</option>
                <option value="emo">Emo</option>
              </select>
            </Field>
            <ColorPreview scheme={preferences.watch('colorScheme')} />
          </Stack>
        </SettingSection>

        <SettingSection
          title="Revenue Display Mode"
          description="Choose whether this app exposes RevenueCat-backed revenue reporting."
        >
          <Stack direction="column" gap={2}>
            <Field label="Display mode" htmlFor={`${id}-revenueDisplayMode`} noMargin>
              <select
                className={input}
                id={`${id}-revenueDisplayMode`}
                data-test="settings-revenue-mode"
                disabled={!canManage}
                {...preferences.register('revenueDisplayMode', { required: t(labels.required) })}
              >
                <option value="none">No revenue data</option>
                <option value="revenuecat">Use RevenueCat for tracking revenue data</option>
              </select>
            </Field>
            <Stack justifyContent="flex-end" wrap>
              <Button
                variant="secondary"
                disabled={preferencesDisabled}
                onClick={() => preferences.reset()}
              >
                {t(labels.cancel)}
              </Button>
              <Button
                type="submit"
                data-test="settings-save-preferences"
                disabled={preferencesDisabled}
              >
                Save preferences
              </Button>
            </Stack>
          </Stack>
        </SettingSection>
      </form>
      <form aria-label="App Information" onSubmit={info.handleSubmit(handleAppInfoSubmit)}>
        {websiteMutation.error && websiteMutation.variables?.domain !== undefined && (
          <div role="alert">{getErrorMessage(websiteMutation.error)}</div>
        )}
        <SettingSection
          title="App Information"
          description="Maintain the platform and public destination associated with this app."
        >
          <Stack direction="column" gap={2}>
            <Field label="Platform" htmlFor={`${id}-platform`} noMargin>
              <select
                className={input}
                id={`${id}-platform`}
                data-test="settings-platform"
                disabled={!canManage}
                {...info.register('platform', {
                  required: t(labels.required),
                  onChange: () =>
                    info.setValue('domain', '', { shouldDirty: true, shouldValidate: true }),
                })}
              >
                <option value="ios">iOS</option>
                <option value="macos">macOS</option>
                <option value="android">Android</option>
                <option value="website">Website</option>
              </select>
            </Field>
            <Field
              label={
                isWebsite
                  ? t(labels.domain)
                  : selectedPlatform === 'android'
                    ? 'Google Play URL'
                    : 'App Store URL'
              }
              invalid={!!info.formState.errors.domain}
              error={info.formState.errors.domain?.message}
              noMargin
            >
              <Input
                data-test="settings-domain"
                autoComplete="off"
                readOnly={!canManage}
                placeholder={
                  isWebsite ? 'example.com' : PLATFORM_STORE_PLACEHOLDERS[selectedPlatform]
                }
                {...info.register('domain', {
                  required: isWebsite && t(labels.required),
                  pattern: { value: DOMAIN_REGEX, message: t(messages.invalidDomain) },
                })}
              />
            </Field>
            <Stack justifyContent="flex-end" wrap>
              <Button variant="secondary" disabled={websiteDisabled} onClick={() => info.reset()}>
                {t(labels.cancel)}
              </Button>
              <Button type="submit" data-test="settings-save-info" disabled={websiteDisabled}>
                Save app information
              </Button>
            </Stack>
          </Stack>
        </SettingSection>
      </form>

      <SettingSection
        title="Allowed browser origins"
        description="Allow sites to send browser events to this app. The protocol, host and port must match exactly. Add subdomains separately."
      >
        <BrowserOriginEditor key={websiteId} websiteId={websiteId} canWrite={canManage} />
      </SettingSection>

      <SettingSection
        title="Danger Zone"
        description="Delete this app and all of its analytics data. This action cannot be undone."
        danger
      >
        <Stack direction="column" alignItems="start">
          <Button
            data-test="settings-delete"
            variant="destructive"
            disabled={!canManage}
            aria-haspopup="dialog"
            onClick={() => setDeleting(true)}
          >
            Delete app
          </Button>
          {deleting && canManage && (
            <Modal title="Delete app" isOpen onDismiss={() => setDeleting(false)}>
              <WebsiteDeleteForm
                websiteId={websiteId}
                onSave={handleDelete}
                onClose={() => setDeleting(false)}
              />
            </Modal>
          )}
          <Text color="secondary">
            Confirmation requires typing DELETE. Closing the dialog leaves the app unchanged.
          </Text>
        </Stack>
      </SettingSection>
    </main>
  );
}
