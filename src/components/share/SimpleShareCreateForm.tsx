import { Button, Field, Input, Spinner, Stack, Switch } from '@grafana/ui';
import { type FormEvent, useState } from 'react';
import { useApi, useMessages, useModified } from '@/components/hooks';
import { type ThemeMode, ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export function SimpleShareCreateForm({
  createPath,
  onSave,
  onCancel,
}: {
  createPath: string;
  onSave?: () => void;
  onCancel?: () => void;
}) {
  const { post } = useApi();
  const { touch } = useModified();
  const { t, labels, getErrorMessage } = useMessages();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<any>(null);
  const [name, setName] = useState('');
  const [allowFilter, setAllowFilter] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>('system');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isPending) return;
    setIsPending(true);
    setError(null);

    try {
      await post(createPath, {
        name,
        parameters: {
          allowFilter,
          theme: theme === 'system' ? undefined : theme,
        },
      });

      touch('shares');
      onSave?.();
    } catch (e) {
      setError(e);
    } finally {
      setIsPending(false);
    }
  };

  const errorMessage = getErrorMessage(error);

  return (
    <form onSubmit={handleSubmit}>
      <Stack direction="column" gap={2}>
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
          {onCancel && (
            <Button type="button" variant="secondary" disabled={isPending} onClick={onCancel}>
              {t(labels.cancel)}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={isPending} aria-busy={isPending}>
            {isPending && <Spinner inline size="sm" />}
            {t(labels.add)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
