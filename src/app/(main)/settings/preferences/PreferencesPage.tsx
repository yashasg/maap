'use client';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { PreferenceSettings } from './PreferenceSettings';

export function PreferencesPage() {
  const { t, labels } = useMessages();

  return (
    <PageBody>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <PageHeader title={t(labels.preferences)} />
        <Panel>
          <PreferenceSettings />
        </Panel>
      </div>
    </PageBody>
  );
}
