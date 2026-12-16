import { Button, Field, Stack, Toggletip } from '@grafana/ui';
import { DateRangeSetting } from '@/app/(main)/settings/preferences/DateRangeSetting';
import { TimeFormatSetting } from '@/app/(main)/settings/preferences/TimeFormatSetting';
import { TimezoneSetting } from '@/app/(main)/settings/preferences/TimezoneSetting';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { Settings } from '@/components/icons';

export function PreferencesButton() {
  const { t, labels } = useMessages();

  const content = (
    <Panel>
      <Stack direction="column" gap={1}>
        <Field label={t(labels.timezone)} noMargin>
          <TimezoneSetting />
        </Field>
        <Field label={t(labels.timeFormat)} noMargin>
          <TimeFormatSetting />
        </Field>
        <Field label={t(labels.defaultDateRange)} noMargin>
          <DateRangeSetting />
        </Field>
      </Stack>
    </Panel>
  );

  return (
    <Toggletip closeButton={false} content={content} fitContent placement="bottom-end">
      <Button aria-label={t(labels.preferences)} fill="text" variant="secondary">
        <Settings size={16} />
      </Button>
    </Toggletip>
  );
}
