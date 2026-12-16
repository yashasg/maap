import { Button, Field, getInputStyles, Input, Stack, useTheme2 } from '@grafana/ui';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import {
  detectPlatform,
  PLATFORM_DOMAINS,
  PLATFORM_STORE_PLACEHOLDERS,
} from '@/app/(main)/websites/WebsiteAddForm';
import { CopyButton } from '@/components/common/CopyButton';
import { useMessages, useUpdateQuery, useWebsite } from '@/components/hooks';
import { DOMAIN_REGEX } from '@/lib/constants';

export function WebsiteEditForm({ websiteId, onSave }: { websiteId: string; onSave?: () => void }) {
  const website = useWebsite();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutate, isPending, error, touch, toast } = useUpdateQuery(`/websites/${websiteId}`);
  const initialPlatform = detectPlatform(website?.domain);
  const initialDomain = Object.values(PLATFORM_DOMAINS).includes(website?.domain)
    ? ''
    : (website?.domain ?? '');

  const input = getInputStyles({ theme: useTheme2() }).input;
  const platformId = useId();
  const {
    register,
    watch,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({ values: { name: website.name, domain: initialDomain, platform: initialPlatform } });
  const isWebsite = watch('platform') === 'website';
  const storeLabel = watch('platform') === 'android' ? 'Google Play URL' : 'App Store URL';
  const submit = handleSubmit(({ domain, name, platform }) => {
    mutate(
      { name, domain: domain.trim() || PLATFORM_DOMAINS[platform] || domain },
      {
        onSuccess: async () => {
          toast(t(messages.saved));
          touch('websites');
          touch(`website:${website.id}`);
          onSave?.();
        },
      },
    );
  });
  return (
    <form onSubmit={submit}>
      {error && <div role="alert">{getErrorMessage(error)}</div>}
      <Field label={t(labels.websiteId)}>
        <Input
          data-test="text-field-websiteId"
          value={website.id}
          readOnly
          suffix={<CopyButton value={website.id} label={t(labels.copy)} />}
        />
      </Field>
      <Field
        data-test="input-name"
        label={t(labels.name)}
        invalid={!!errors.name}
        error={errors.name?.message}
      >
        <Input {...register('name', { required: t(labels.required) })} />
      </Field>
      <Field label="Platform">
        <select
          id={platformId}
          className={input}
          data-test="select-platform"
          {...register('platform', {
            onChange: e => {
              if (
                e.target.value === 'website' &&
                Object.values(PLATFORM_DOMAINS).includes(watch('domain'))
              )
                setValue('domain', '', { shouldDirty: true });
            },
          })}
        >
          <option value="ios">iOS</option>
          <option value="macos">macOS</option>
          <option value="android">Android</option>
          <option value="website">{t(labels.website)}</option>
        </select>
      </Field>
      <Field
        label={isWebsite ? t(labels.domain) : storeLabel}
        data-test="input-domain"
        invalid={!!errors.domain}
        error={errors.domain?.message}
      >
        <Input
          placeholder={isWebsite ? 'example.com' : PLATFORM_STORE_PLACEHOLDERS[watch('platform')]}
          {...register('domain', {
            required: isWebsite && t(labels.required),
            pattern: { value: DOMAIN_REGEX, message: t(messages.invalidDomain) },
          })}
        />
      </Field>
      <Stack justifyContent="flex-end">
        <Button type="submit" disabled={isPending} data-test="button-submit">
          {t(labels.save)}
        </Button>
      </Stack>
    </form>
  );
}
