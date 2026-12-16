import { Button, Field, Input, Stack } from '@grafana/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import { CopyButton } from '@/components/common/CopyButton';
import { useConfig, useLinkQuery, useMessages } from '@/components/hooks';
import { useUpdateQuery } from '@/components/hooks/queries/useUpdateQuery';
import { RefreshCw } from '@/components/icons';
import { LINKS_URL } from '@/lib/constants';
import { getRandomChars } from '@/lib/generate';
import { isValidUrl } from '@/lib/url';

const generateId = () => getRandomChars(9);

export function LinkEditForm({
  linkId,
  teamId,
  onSave,
  onClose,
}: {
  linkId?: string;
  teamId?: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutate, error, isPending, touch, toast } = useUpdateQuery(
    linkId ? `/links/${linkId}` : '/links',
    { id: linkId, teamId },
  );
  const config = useConfig();
  const hostUrl = config?.linksUrl || LINKS_URL;
  const { data, isLoading, error: loadError } = useLinkQuery(linkId);
  const [defaultSlug] = useState(generateId);
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<{ name: string; slug: string; url: string }>({
    values: { slug: data?.slug ?? defaultSlug, name: data?.name ?? '', url: data?.url ?? '' },
  });
  const link = `${hostUrl}/${watch('slug')}`;
  const required = t(labels.required);
  const submit = handleSubmit(values =>
    mutate(values, {
      onSuccess: () => {
        toast(t(messages.saved));
        touch('links');
        touch(`link:${linkId}`);
        onSave?.();
        onClose?.();
      },
    }),
  );
  if (linkId && isLoading) return <PageLoading />;
  if (loadError && !data) return <p role="alert">{getErrorMessage(loadError)}</p>;
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
        <Input {...register('name', { required })} autoComplete="off" autoFocus />
      </Field>
      <Field label={t(labels.destinationUrl)} invalid={!!errors.url} error={errors.url?.message}>
        <Input
          {...register('url', {
            required,
            validate: (value, values) =>
              (isValidUrl(value) && value !== `${hostUrl}/${values.slug}`) || t(labels.invalidUrl),
          })}
          placeholder="https://example.com"
          autoComplete="off"
        />
      </Field>
      {config?.cloudMode ? (
        <input type="hidden" {...register('slug', { required })} />
      ) : (
        <Field label={t(labels.slug)} invalid={!!errors.slug} error={errors.slug?.message}>
          <Input
            {...register('slug', { required })}
            autoComplete="off"
            suffix={
              <Button
                variant="secondary"
                size="sm"
                fill="text"
                aria-label={t(labels.regenerate)}
                onClick={() =>
                  setValue('slug', generateId(), { shouldDirty: true, shouldValidate: true })
                }
              >
                <RefreshCw size={16} aria-hidden />
              </Button>
            }
          />
        </Field>
      )}
      <Field label={t(labels.link)}>
        <Input readOnly value={link} suffix={<CopyButton value={link} label={t(labels.copy)} />} />
      </Field>
      <Stack justifyContent="flex-end" gap={1.5}>
        {onClose && (
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            {t(labels.cancel)}
          </Button>
        )}
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Stack>
    </form>
  );
}
