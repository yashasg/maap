import { Button, Combobox, Stack } from '@grafana/ui';
import { useLocale, useMessages } from '@/components/hooks';
import { DEFAULT_LOCALE } from '@/lib/constants';
import { languages } from '@/lib/lang';

const options = Object.entries(languages).map(([value, { label }]) => ({
  value,
  label: `${label} (${value})`,
}));

export function LanguageSetting() {
  const { t, labels } = useMessages();
  const { locale, saveLocale } = useLocale();

  return (
    <Stack gap={1.5} wrap="wrap">
      <Combobox
        aria-label={t(labels.language)}
        width={31}
        options={options}
        value={locale}
        onChange={option => option && saveLocale(option.value)}
      />
      <Button variant="secondary" onClick={() => saveLocale(DEFAULT_LOCALE)}>
        {t(labels.reset)}
      </Button>
    </Stack>
  );
}
