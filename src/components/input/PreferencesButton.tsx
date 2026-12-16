import { Button, Field, Stack, Toggletip } from '@grafana/ui';
import { clientComponent } from '@/app/clientComponent';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { Settings } from '@/components/icons';

const Preferences = clientComponent(
  async () => {
    const [{ TimezoneSetting }, { TimeFormatSetting }, { DateRangeSetting }] = await Promise.all([
      import('@/app/(main)/settings/preferences/TimezoneSetting'),
      import('@/app/(main)/settings/preferences/TimeFormatSetting'),
      import('@/app/(main)/settings/preferences/DateRangeSetting'),
    ]);
    return function PreferencesContent() {
      const { t, labels } = useMessages();
      return (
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
    };
  },
  <progress aria-label="Loading" />,
);

export function PreferencesButton() {
  const { t, labels } = useMessages();
  return (
    <Toggletip content={<Preferences />} fitContent placement="bottom-end">
      <Button aria-label={t(labels.preferences)} fill="text" variant="secondary">
        <Settings size={16} />
      </Button>
    </Toggletip>
  );
}
