import { Button, Field, getInputStyles, Input, Stack, useTheme2 } from '@grafana/ui';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { DOMAIN_REGEX } from '@/lib/constants';

export const PLATFORM_DOMAINS: Record<string, string> = {
  ios: 'app.ios',
  macos: 'app.macos',
  android: 'app.android',
};

export const PLATFORM_LABELS: Record<string, string> = {
  'app.ios': 'iOS',
  'app.macos': 'macOS',
  'app.android': 'Android',
};

export const PLATFORM_STORE_PLACEHOLDERS: Record<string, string> = {
  ios: 'https://apps.apple.com/app/id123456789',
  macos: 'https://apps.apple.com/app/id123456789',
  android: 'https://play.google.com/store/apps/details?id=com.example.app',
};

export function detectPlatform(domain?: string): 'ios' | 'macos' | 'android' | 'website' {
  if (!domain) return 'ios';
  if (
    domain === 'app.macos' ||
    /(?:apps|itunes)\.apple\.com\/.*(?:\bmt=12\b|\/mac-app\/)/i.test(domain)
  ) {
    return 'macos';
  }
  if (domain === 'app.ios' || /(?:apps|itunes)\.apple\.com\//i.test(domain)) {
    return 'ios';
  }
  if (domain === 'app.android' || /play\.google\.com\//i.test(domain)) {
    return 'android';
  }
  return 'website';
}

export function formatPlatformDomain(domain?: string): string | null {
  if (!domain) return null;
  if (PLATFORM_LABELS[domain]) return PLATFORM_LABELS[domain];
  if (/(?:apps|itunes)\.apple\.com\//i.test(domain)) {
    const id = domain.match(/\/id(\d+)/i)?.[1];
    return id ? `App Store (id${id})` : 'App Store';
  }
  if (/play\.google\.com\//i.test(domain)) {
    const pkg = domain.match(/[?&]id=([a-zA-Z0-9._]+)/i)?.[1];
    return pkg ? `Google Play (${pkg})` : 'Google Play';
  }
  return null;
}

export function WebsiteAddForm({
  teamId,
  onSave,
  onClose,
  closeOnSave = true,
}: {
  teamId?: string;
  onSave?: (website: any) => void | Promise<void>;
  onClose?: () => void;
  closeOnSave?: boolean;
}) {
  const { t, labels, messages } = useMessages();
  const { mutateAsync, isPending } = useUpdateQuery('/websites', { teamId });
  const input = getInputStyles({ theme: useTheme2() }).input;
  const platformId = useId();
  const hintId = useId();
  const {
    register,
    watch,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: { name: '', platform: 'ios', domain: '' },
  });
  const platform = watch('platform');
  const isWebsite = platform === 'website';
  const store = platform === 'android' ? 'Google Play' : 'App Store';
  const pending = isPending || isSubmitting;

  const submit = handleSubmit(async ({ platform, name, domain }) => {
    let website;
    try {
      website = await mutateAsync({
        name,
        domain: domain.trim() || PLATFORM_DOMAINS[platform] || domain,
      });
    } catch (error) {
      setError('root', { message: error instanceof Error ? error.message : t(messages.error) });
      return;
    }

    await onSave?.(website);

    if (closeOnSave) {
      onClose?.();
    }
  });

  return (
    <form onSubmit={submit}>
      {errors.root && <div role="alert">{errors.root.message}</div>}
      <Field
        label={t(labels.name)}
        data-test="input-name"
        invalid={!!errors.name}
        error={errors.name?.message}
      >
        <Input autoComplete="off" {...register('name', { required: t(labels.required) })} />
      </Field>
      <Field label="Platform">
        <select
          id={platformId}
          className={input}
          {...register('platform', {
            onChange: () => setValue('domain', '', { shouldDirty: true }),
          })}
          data-test="select-platform"
        >
          <option value="ios">iOS</option>
          <option value="macos">macOS</option>
          <option value="android">Android</option>
          <option value="website">{t(labels.website)}</option>
        </select>
      </Field>

      <Field
        label={isWebsite ? t(labels.domain) : t('workspaceHome.store-url', { store })}
        data-test="input-domain"
        invalid={!!errors.domain}
        error={errors.domain?.message}
      >
        <Input
          aria-describedby={!isWebsite && !errors.domain ? hintId : undefined}
          {...register('domain', {
            required: isWebsite && t(labels.required),
            pattern: { value: DOMAIN_REGEX, message: t(messages.invalidDomain) },
          })}
          autoComplete="off"
          placeholder={isWebsite ? 'example.com' : PLATFORM_STORE_PLACEHOLDERS[platform]}
        />
      </Field>
      {!isWebsite && (
        <p id={hintId}>
          {t('workspaceHome.store-url-hint', {
            platform: PLATFORM_LABELS[PLATFORM_DOMAINS[platform]],
          })}
        </p>
      )}

      <Stack justifyContent="flex-end" gap={1.5}>
        {onClose && (
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {t(labels.cancel)}
          </Button>
        )}
        <Button type="submit" data-test="button-submit" disabled={pending}>
          {t(labels.save)}
        </Button>
      </Stack>
    </form>
  );
}
