import { Button, Field, Input, Spinner, Stack, Switch } from '@grafana/ui';
import { type FormEvent, useEffect, useState } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { useApi, useConfig, useMessages, useModified } from '@/components/hooks';
import { type ThemeMode, ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export function SimpleShareEditForm({
  shareId,
  onSave,
  onClose,
}: {
  shareId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const config = useConfig();
  const { get, post } = useApi();
  const { touch } = useModified();
  const { modified } = useModified('shares');
  const [share, setShare] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<any>(null);
  const [name, setName] = useState('');
  const [allowFilter, setAllowFilter] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>('system');

  const getUrl = (slug: string) => {
    return `${config?.cloudMode ? process.env.cloudUrl : window?.location.origin}${process.env.basePath || ''}/share/${slug}`;
  };

  useEffect(() => {
    let active = true;

    const loadShare = async () => {
      setIsLoading(true);
      setError(null);
      setShare(null);
      try {
        const data = await get(`/share/id/${shareId}`);
        if (!active) return;
        setShare(data);
        setName(data?.name || '');
        setAllowFilter(data?.parameters?.allowFilter ?? true);
        setTheme(data?.parameters?.theme || 'system');
      } catch (error) {
        if (active) setError(error);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadShare();
    return () => {
      active = false;
    };
  }, [get, modified, shareId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isPending || !share) return;
    setIsPending(true);
    setError(null);

    try {
      await post(`/share/id/${shareId}`, {
        name,
        slug: share.slug,
        parameters: {
          ...(share.parameters || {}),
          allowFilter,
          theme: theme === 'system' ? undefined : theme,
        },
      });

      touch('shares');
      onSave?.();
      onClose?.();
    } catch (e) {
      setError(e);
    } finally {
      setIsPending(false);
    }
  };

  if (isLoading) {
    return (
      <div role="status" aria-label="Loading">
        <Spinner />
      </div>
    );
  }

  const errorMessage = getErrorMessage(error);

  if (!share) {
    return errorMessage ? <p role="alert">{errorMessage}</p> : null;
  }

  const shareUrl = getUrl(share.slug);

  return (
    <form onSubmit={handleSubmit}>
      <Stack direction="column" gap={3}>
        <Field label={t(labels.shareUrl)} htmlFor="shareUrl">
          <Input
            id="shareUrl"
            value={shareUrl}
            readOnly
            suffix={<CopyButton value={shareUrl} label="Copy URL" />}
          />
        </Field>
        <Field label={t(labels.name)} htmlFor="name" required>
          <Input
            id="name"
            name="name"
            autoComplete="off"
            autoFocus
            required
            value={name}
            onChange={event => setName(event.currentTarget.value)}
          />
        </Field>
        <Stack gap={3} wrap>
          <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
            <legend>{t(labels.filters)}</legend>
            <Stack alignItems="center" gap={1}>
              <Switch
                id="allowFilter"
                value={allowFilter}
                onChange={event => setAllowFilter(event.currentTarget.checked)}
              />
              <label htmlFor="allowFilter">{t(labels.filtersEnabled)}</label>
            </Stack>
          </fieldset>
          <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
            <legend>{t(labels.theme)}</legend>
            <ThemeModeSelector value={theme} includeSystem onChange={setTheme} />
          </fieldset>
        </Stack>
        {errorMessage && <p role="alert">{errorMessage}</p>}
        <Stack justifyContent="flex-end">
          {onClose && (
            <Button type="button" variant="secondary" disabled={isPending} onClick={onClose}>
              {t(labels.cancel)}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={isPending} aria-busy={isPending}>
            {isPending && <Spinner inline size="sm" />}
            {t(labels.save)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
