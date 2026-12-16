import { Button, Combobox, Stack } from '@grafana/ui';
import { useMessages, useTimezone } from '@/components/hooks';
import { getTimezone } from '@/lib/date';

const timezones = Intl.supportedValuesOf('timeZone').map(value => ({ value }));

export function TimezoneSetting() {
  const { t, labels } = useMessages();
  const { timezone, saveTimezone } = useTimezone();

  return (
    <Stack gap={1.5} wrap="wrap">
      <Combobox
        aria-label={t(labels.timezone)}
        width={31}
        options={timezones}
        value={timezone}
        onChange={option => option && saveTimezone(option.value)}
      />
      <Button variant="secondary" onClick={() => saveTimezone(getTimezone())}>
        {t(labels.reset)}
      </Button>
    </Stack>
  );
}
