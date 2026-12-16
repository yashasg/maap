'use client';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { ProfileSettings } from './ProfileSettings';

export function ProfilePage() {
  const { t, labels } = useMessages();

  return (
    <PageBody>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <PageHeader title={t(labels.profile)} />
        <Panel>
          <ProfileSettings />
        </Panel>
      </div>
    </PageBody>
  );
}
