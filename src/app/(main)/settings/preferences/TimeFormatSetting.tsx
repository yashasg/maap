import { Button, Combobox, Stack } from '@grafana/ui';
import { useMessages } from '@/components/hooks';
import { DEFAULT_TIME_FORMAT, TIME_FORMAT_CONFIG, TIME_FORMATS } from '@/lib/constants';
import { setItem } from '@/lib/storage';
import { setTimeFormat, useApp } from '@/store/app';

const selector = (state: { timeFormat: string }) => state.timeFormat;

export function TimeFormatSetting() {
  const { t, labels } = useMessages();
  const timeFormat = useApp(selector);

  const saveTimeFormat = (value: string) => {
    setItem(TIME_FORMAT_CONFIG, value);
    setTimeFormat(value);
  };

  return (
    <Stack gap={1.5} wrap="wrap">
      <Combobox
        aria-label={t(labels.timeFormat)}
        width={31}
        value={timeFormat}
        onChange={option => option && saveTimeFormat(option.value)}
        options={[
          { value: TIME_FORMATS.auto, label: t(labels.languageDefault) },
          { value: TIME_FORMATS.h12, label: t(labels.format12Hour) },
          { value: TIME_FORMATS.h24, label: t(labels.format24Hour) },
        ]}
      />
      <Button variant="secondary" onClick={() => saveTimeFormat(DEFAULT_TIME_FORMAT)}>
        {t(labels.reset)}
      </Button>
    </Stack>
  );
}
