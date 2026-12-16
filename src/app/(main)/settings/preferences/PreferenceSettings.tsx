import { useLoginQuery, useMessages } from '@/components/hooks';
import { DateRangeSetting } from './DateRangeSetting';
import { LanguageSetting } from './LanguageSetting';
import { ThemeSetting } from './ThemeSetting';
import { TimeFormatSetting } from './TimeFormatSetting';
import { TimezoneSetting } from './TimezoneSetting';
import { VersionSetting } from './VersionSetting';

export function PreferenceSettings() {
  const { user } = useLoginQuery();
  const { t, labels } = useMessages();

  if (!user) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <fieldset>
        <legend>{t(labels.defaultDateRange)}</legend>
        <DateRangeSetting />
      </fieldset>
      <fieldset>
        <legend>{t(labels.timezone)}</legend>
        <TimezoneSetting />
      </fieldset>
      <fieldset>
        <legend>{t(labels.timeFormat)}</legend>
        <TimeFormatSetting />
      </fieldset>
      <fieldset>
        <legend>{t(labels.language)}</legend>
        <LanguageSetting />
      </fieldset>
      <fieldset>
        <legend>{t(labels.theme)}</legend>
        <ThemeSetting />
      </fieldset>
      <dl>
        <dt>{t(labels.version)}</dt>
        <dd>
          <VersionSetting />
        </dd>
      </dl>
    </div>
  );
}
