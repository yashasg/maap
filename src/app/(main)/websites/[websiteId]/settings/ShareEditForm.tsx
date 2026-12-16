import { Button, Checkbox, Field, Grid, InlineSwitch, Input, Stack, Text } from '@grafana/ui';
import { useForm } from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import { CopyButton } from '@/components/common/CopyButton';
import { useApi, useConfig, useMessages, useModified } from '@/components/hooks';
import { type ThemeMode, ThemeModeSelector } from '@/components/input/ThemeModeSelector';
import { SHARE_NAV_ITEMS } from './constants';

type ShareValues = {
  name: string;
  allowFilter: boolean;
  theme: ThemeMode;
  sections: Record<string, boolean>;
};
interface Share {
  name: string;
  slug: string;
  parameters?: {
    theme?: ThemeMode;
    allowFilter?: boolean;
    [key: string]: boolean | ThemeMode | undefined;
  };
}
const items = SHARE_NAV_ITEMS.flatMap(section => section.items);

export function ShareEditForm({
  shareId,
  websiteId,
  onSave,
  onClose,
}: {
  shareId?: string;
  websiteId?: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const { cloudMode } = useConfig();
  const { get, post, useQuery, useMutation } = useApi();
  const { modified, touch } = useModified('shares');
  const query = useQuery<Share>({
    queryKey: ['share', shareId, modified],
    enabled: !!shareId,
    gcTime: 0,
    queryFn: ({ signal }) => get(`/share/id/${shareId}`, {}, undefined, signal),
  });
  const share = query.data;
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ShareValues>({
    values: {
      name: share?.name ?? '',
      allowFilter: share?.parameters?.allowFilter ?? true,
      theme: share?.parameters?.theme || 'system',
      sections: Object.fromEntries(
        items.map(({ id }) => [
          id,
          (share?.parameters?.[id] ?? (id === 'overview' || id === 'events')) === true,
        ]),
      ),
    },
  });
  const values = watch();
  const save = useMutation({
    mutationFn: ({ name, sections, theme, allowFilter }: ShareValues) => {
      const parameters = {
        ...sections,
        allowFilter,
        theme: theme === 'system' ? undefined : theme,
      };
      return shareId
        ? post(`/share/id/${shareId}`, { name, slug: share.slug, parameters })
        : post(`/websites/${websiteId}/shares`, { name, parameters });
    },
    onSuccess: () => {
      touch('shares');
      onSave?.();
      onClose?.();
    },
  });
  if (shareId && query.error) return <div role="alert">{getErrorMessage(query.error)}</div>;
  if (shareId && !share) return <PageLoading />;
  const url = share
    ? `${cloudMode ? process.env.cloudUrl : window.location.origin}${process.env.basePath || ''}/share/${share.slug}`
    : null;
  const canSubmit =
    !save.isPending &&
    values.name.trim().length > 0 &&
    Object.values(values.sections).some(Boolean);
  return (
    <form
      onSubmit={handleSubmit(data => {
        if (canSubmit) save.mutate(data);
      })}
    >
      <Stack direction="column" gap={3}>
        {save.error && <div role="alert">{getErrorMessage(save.error)}</div>}
        {url && (
          <Field label={t(labels.shareUrl)} noMargin>
            <Input
              value={url}
              readOnly
              suffix={<CopyButton value={url} label={t(labels.copy)} />}
            />
          </Field>
        )}
        <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message} noMargin>
          <Input
            autoComplete="off"
            autoFocus={!shareId}
            {...register('name', { required: t(labels.required) })}
          />
        </Field>
        <Grid columns={{ xs: 1, sm: 2 }} gap={1.5}>
          <Stack direction="column">
            <Text weight="medium">{t(labels.filters)}</Text>
            <InlineSwitch
              transparent
              showLabel
              label={t(labels.filtersEnabled)}
              aria-label={t(labels.filtersEnabled)}
              value={values.allowFilter}
              onChange={e => setValue('allowFilter', e.currentTarget.checked)}
            />
          </Stack>
          <Stack direction="column">
            <Text weight="medium">{t(labels.theme)}</Text>
            <ThemeModeSelector
              value={values.theme}
              includeSystem
              onChange={value => setValue('theme', value)}
            />
          </Stack>
        </Grid>
        <Grid columns={{ xs: 2, lg: 3 }} gap={1.5}>
          {SHARE_NAV_ITEMS.map(section => (
            <Stack direction="column" key={section.section}>
              <Text weight="bold">{t(labels[section.section])}</Text>
              {section.items.map(({ id, label }) => (
                <Checkbox
                  key={id}
                  label={t(labels[label])}
                  value={values.sections[id]}
                  onChange={event => setValue(`sections.${id}`, event.currentTarget.checked)}
                />
              ))}
            </Stack>
          ))}
        </Grid>
        <Stack justifyContent="flex-end" gap={1.5}>
          {onClose && (
            <Button variant="secondary" disabled={save.isPending} onClick={onClose}>
              {t(labels.cancel)}
            </Button>
          )}
          <Button type="submit" disabled={!canSubmit}>
            {t(labels.save)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
