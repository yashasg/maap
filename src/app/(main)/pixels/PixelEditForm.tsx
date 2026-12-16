import { Button, Field, Input, Stack } from '@grafana/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import { CopyButton } from '@/components/common/CopyButton';
import { useConfig, useMessages, usePixelQuery } from '@/components/hooks';
import { useUpdateQuery } from '@/components/hooks/queries/useUpdateQuery';
import { RefreshCw } from '@/components/icons';
import { PIXELS_URL } from '@/lib/constants';
import { getRandomChars } from '@/lib/generate';

const generateId = () => getRandomChars(9);

export function PixelEditForm({
  pixelId,
  teamId,
  onSave,
  onClose,
}: {
  pixelId?: string;
  teamId?: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutate, error, isPending, touch, toast } = useUpdateQuery(
    pixelId ? `/pixels/${pixelId}` : '/pixels',
    { id: pixelId, teamId },
  );
  const hostUrl = useConfig()?.pixelsUrl || PIXELS_URL;
  const { data, isLoading, error: loadError } = usePixelQuery(pixelId);
  const [defaultSlug] = useState(generateId);
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<{ name: string; slug: string }>({
    values: { slug: data?.slug ?? defaultSlug, name: data?.name ?? '' },
  });
  const link = `${hostUrl}/${watch('slug')}`;
  const submit = handleSubmit(values =>
    mutate(values, {
      onSuccess: () => {
        toast(t(messages.saved));
        touch('pixels');
        touch(`pixel:${pixelId}`);
        onSave?.();
        onClose?.();
      },
    }),
  );
  if (pixelId && isLoading) return <PageLoading />;
  if (loadError && !data) return <p role="alert">{getErrorMessage(loadError)}</p>;
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
        <Input {...register('name', { required: t(labels.required) })} autoComplete="off" />
      </Field>
      <input type="hidden" {...register('slug', { required: t(labels.required) })} />
      <Field label={t(labels.link)} invalid={!!errors.slug} error={errors.slug?.message}>
        <Input
          readOnly
          value={link}
          suffix={
            <Stack gap={0}>
              <CopyButton value={link} label={t(labels.copy)} />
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
            </Stack>
          }
        />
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
