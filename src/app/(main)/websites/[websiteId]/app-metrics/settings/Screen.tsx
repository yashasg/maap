'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertTitle,
  Button,
  Column,
  Dialog,
  DialogTrigger,
  Form,
  FormButtons,
  FormField,
  FormSubmitButton,
  Heading,
  ListItem,
  Loading,
  LoadingButton,
  Modal,
  Select,
  Text,
  TextField,
  useToast,
} from '@umami/react-zen';
import { type ReactNode, useRef, useState } from 'react';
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
        <Heading size="base">{title}</Heading>
        <Text color="muted">{description}</Text>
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
    return <Text color="muted">Only the app or team owner can manage browser origins.</Text>;
  }
  if (query.error) {
    return (
      <Alert variant="danger">
        <AlertTitle>Could not load browser origins.</AlertTitle>
        <Button onPress={() => query.refetch()}>Try again</Button>
      </Alert>
    );
  }
  if (!query.data) return <Loading />;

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
      <Column gap="4">
        <div className={styles.originRow}>
          <TextField
            ref={input}
            label="Browser origin"
            placeholder="https://example.com"
            autoComplete="off"
            autoCapitalize="none"
            dir="ltr"
            spellCheck={false}
            inputMode="url"
            value={value}
            isDisabled={save.isPending}
            onChange={text => {
              setValue(text);
              setError('');
            }}
            aria-invalid={!!error}
            aria-describedby={error ? 'origin-error' : undefined}
          />
          <Button type="submit" isDisabled={!value.trim() || save.isPending}>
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
                    isDisabled={save.isPending}
                    onPress={() => {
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
            <Text color="muted">No browser origins listed.</Text>
          )}
        </div>
        {save.error && (
          <div role="alert" className={styles.originError}>
            Could not save browser origins. Check your access and try again.
          </div>
        )}
        <FormButtons>
          <Button
            isDisabled={save.isPending}
            onPress={() => {
              setDraft(null);
              setValue('');
              setError('');
              save.reset();
            }}
          >
            {t(labels.cancel)}
          </Button>
          <LoadingButton
            variant="primary"
            isDisabled={save.isPending || !changed || !!error}
            isLoading={save.isPending}
            onPress={() => apply(true)}
          >
            Save origins
          </LoadingButton>
        </FormButtons>
      </Column>
    </form>
  );
}

export default function Screen({ websiteId }: { websiteId: string }) {
  const website = useWebsite();
  const settingsQuery = useAppSettingsQuery(websiteId);
  const settingsMutation = useAppSettingsMutation(websiteId);
  const websiteMutation = useUpdateQuery(`/websites/${websiteId}`);
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { router, renderUrl } = useNavigation();
  const { toast } = useToast();
  const [nameVersion, setNameVersion] = useState(0);
  const [preferenceVersion, setPreferenceVersion] = useState(0);
  const [infoVersion, setInfoVersion] = useState(0);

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

  const saveWebsite = async (data: Record<string, string>, onSuccess: () => void) => {
    if (!canManage) return;

    await websiteMutation.mutateAsync(data, {
      onSuccess: () => {
        toast(t(messages.saved));
        websiteMutation.touch('websites');
        websiteMutation.touch(`website:${websiteId}`);
        onSuccess();
      },
    });
  };

  const handleNameSubmit = async ({ name }: { name: string }) => {
    await saveWebsite({ name }, () => setNameVersion(value => value + 1));
  };

  const handlePreferencesSubmit = async (data: typeof DEFAULT_APP_SETTINGS) => {
    if (!canManage) return;

    await settingsMutation.mutateAsync(data, {
      onSuccess: () => {
        toast(t(messages.saved));
        settingsMutation.touch(`app-settings:${websiteId}`);
        setPreferenceVersion(value => value + 1);
      },
    });
  };

  const handleAppInfoSubmit = async ({
    platform: selectedPlatform,
    domain,
  }: {
    platform: Platform;
    domain: string;
  }) => {
    const trimmedDomain = domain?.trim();
    const nextDomain = trimmedDomain || PLATFORM_DOMAINS[selectedPlatform] || website?.domain || '';

    await saveWebsite({ domain: nextDomain }, () => {
      setInfoVersion(value => value + 1);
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
          <Heading size="2xl">App Settings</Heading>
          <Text color="muted">Loading settings for this app.</Text>
        </div>
        <Loading />
      </main>
    );
  }

  if (settingsQuery.error) {
    return (
      <main className={styles.screen}>
        <div className={styles.header}>
          <Heading size="2xl">App Settings</Heading>
        </div>
        <Alert variant="danger">
          <AlertTitle>{getErrorMessage(settingsQuery.error)}</AlertTitle>
          <Button onPress={() => settingsQuery.refetch()}>Try again</Button>
        </Alert>
      </main>
    );
  }

  return (
    <main className={styles.screen}>
      <div className={styles.header}>
        <Heading size="2xl">App Settings</Heading>
        <Text color="muted">
          Configure the selected app. Changes apply only to this app and are checked against your
          access before they are saved.
        </Text>
      </div>

      {!canManage && (
        <div className={styles.readOnlyNotice} role="status">
          <Text weight="bold">Read-only access</Text>
          <Text color="muted">
            You can review these settings, but your role cannot change or delete this app.
          </Text>
        </div>
      )}

      <Form
        key={`name-${website?.id}-${nameVersion}`}
        onSubmit={handleNameSubmit}
        error={getErrorMessage(websiteMutation.error)}
        values={{ name: website?.name ?? '' }}
      >
        <SettingSection title="Name" description="Use this field to rename your app.">
          <Column gap="4">
            <FormField label="App name" name="name" rules={{ required: t(labels.required) }}>
              <TextField data-test="settings-name" autoComplete="off" isReadOnly={!canManage} />
            </FormField>
            <FormButtons>
              <Button
                isDisabled={!canManage || websiteMutation.isPending}
                onPress={() => setNameVersion(value => value + 1)}
              >
                {t(labels.cancel)}
              </Button>
              <FormSubmitButton
                data-test="settings-save-name"
                variant="primary"
                isDisabled={!canManage || websiteMutation.isPending}
                isLoading={websiteMutation.isPending}
              >
                Save name
              </FormSubmitButton>
            </FormButtons>
          </Column>
        </SettingSection>
      </Form>

      <Form
        key={`preferences-${websiteId}-${preferenceVersion}-${settingsQuery.dataUpdatedAt}`}
        onSubmit={handlePreferencesSubmit}
        error={getErrorMessage(settingsMutation.error)}
        values={{
          overviewLayout: settings.overviewLayout,
          colorScheme: settings.colorScheme,
          revenueDisplayMode: settings.revenueDisplayMode,
        }}
      >
        {({ watch }) => {
          const selectedColorScheme = watch('colorScheme') as AppColorScheme;

          return (
            <>
              <SettingSection
                title="Overview Layout"
                description="Choose whether Overview presents application or website-oriented data."
              >
                <FormField
                  label="Layout"
                  name="overviewLayout"
                  rules={{ required: t(labels.required) }}
                >
                  <Select isDisabled={!canManage} data-test="settings-overview-layout">
                    <ListItem id="application">Display application related data</ListItem>
                    <ListItem id="website">Show data for a blog or static website</ListItem>
                  </Select>
                </FormField>
              </SettingSection>

              <SettingSection
                title="Color Scheme"
                description="Choose the shared report palette for this app."
              >
                <Column gap="3">
                  <FormField
                    label="Color scheme"
                    name="colorScheme"
                    rules={{ required: t(labels.required) }}
                  >
                    <Select isDisabled={!canManage} data-test="settings-color-scheme">
                      <ListItem id="default">Default</ListItem>
                      <ListItem id="vibrant">Vibrant</ListItem>
                      <ListItem id="high-contrast">High Contrast</ListItem>
                      <ListItem id="emo">Emo</ListItem>
                    </Select>
                  </FormField>
                  <ColorPreview scheme={selectedColorScheme || settings.colorScheme} />
                </Column>
              </SettingSection>

              <SettingSection
                title="Revenue Display Mode"
                description="Choose whether this app exposes RevenueCat-backed revenue reporting."
              >
                <Column gap="4">
                  <FormField
                    label="Display mode"
                    name="revenueDisplayMode"
                    rules={{ required: t(labels.required) }}
                  >
                    <Select isDisabled={!canManage} data-test="settings-revenue-mode">
                      <ListItem id="none">No revenue data</ListItem>
                      <ListItem id="revenuecat">Use RevenueCat for tracking revenue data</ListItem>
                    </Select>
                  </FormField>
                  <FormButtons>
                    <Button
                      isDisabled={!canManage || settingsMutation.isPending}
                      onPress={() => setPreferenceVersion(value => value + 1)}
                    >
                      {t(labels.cancel)}
                    </Button>
                    <FormSubmitButton
                      data-test="settings-save-preferences"
                      variant="primary"
                      isDisabled={!canManage || settingsMutation.isPending}
                      isLoading={settingsMutation.isPending}
                    >
                      Save preferences
                    </FormSubmitButton>
                  </FormButtons>
                </Column>
              </SettingSection>
            </>
          );
        }}
      </Form>

      <Form
        key={`info-${website?.id}-${infoVersion}`}
        onSubmit={handleAppInfoSubmit}
        error={getErrorMessage(websiteMutation.error)}
        values={{ platform, domain: initialDomain }}
      >
        {({ watch, setValue }) => {
          const selectedPlatform = (watch('platform') || platform) as Platform;
          const isWebsite = selectedPlatform === 'website';
          const storeLabel = selectedPlatform === 'android' ? 'Google Play URL' : 'App Store URL';

          const handlePlatformChange = (value: string | number | null) => {
            const nextPlatform = (value || 'website') as Platform;
            setValue('platform', nextPlatform, { shouldDirty: true });
            setValue('domain', '', { shouldDirty: true });
          };

          return (
            <SettingSection
              title="App Information"
              description="Maintain the platform and public destination associated with this app."
            >
              <Column gap="4">
                <FormField
                  label="Platform"
                  name="platform"
                  rules={{ required: t(labels.required) }}
                >
                  <Select
                    value={selectedPlatform}
                    onChange={handlePlatformChange}
                    isDisabled={!canManage}
                    data-test="settings-platform"
                  >
                    <ListItem id="ios">iOS</ListItem>
                    <ListItem id="macos">macOS</ListItem>
                    <ListItem id="android">Android</ListItem>
                    <ListItem id="website">Website</ListItem>
                  </Select>
                </FormField>
                <FormField
                  label={isWebsite ? t(labels.domain) : storeLabel}
                  name="domain"
                  rules={{
                    ...(isWebsite ? { required: t(labels.required) } : {}),
                    pattern: {
                      value: DOMAIN_REGEX,
                      message: t(messages.invalidDomain),
                    },
                  }}
                >
                  <TextField
                    data-test="settings-domain"
                    autoComplete="off"
                    isReadOnly={!canManage}
                    placeholder={
                      isWebsite ? 'example.com' : PLATFORM_STORE_PLACEHOLDERS[selectedPlatform]
                    }
                  />
                </FormField>
                <FormButtons>
                  <Button
                    isDisabled={!canManage || websiteMutation.isPending}
                    onPress={() => setInfoVersion(value => value + 1)}
                  >
                    {t(labels.cancel)}
                  </Button>
                  <FormSubmitButton
                    data-test="settings-save-info"
                    variant="primary"
                    isDisabled={!canManage || websiteMutation.isPending}
                    isLoading={websiteMutation.isPending}
                  >
                    Save app information
                  </FormSubmitButton>
                </FormButtons>
              </Column>
            </SettingSection>
          );
        }}
      </Form>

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
        <Column gap="2">
          <DialogTrigger>
            <Button data-test="settings-delete" variant="danger" isDisabled={!canManage}>
              Delete app
            </Button>
            <Modal>
              <Dialog title="Delete app" style={{ width: 'min(25rem, calc(100vw - 2rem))' }}>
                {({ close }) => (
                  <WebsiteDeleteForm websiteId={websiteId} onSave={handleDelete} onClose={close} />
                )}
              </Dialog>
            </Modal>
          </DialogTrigger>
          <Text color="muted">
            Confirmation requires typing DELETE. Closing the dialog leaves the app unchanged.
          </Text>
        </Column>
      </SettingSection>
    </main>
  );
}
