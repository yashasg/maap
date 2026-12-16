'use client';
import { WebsitesDataTable } from '@/app/(main)/websites/WebsitesDataTable';
import { SectionHeader } from '@/components/common/SectionHeader';
import { useMessages } from '@/components/hooks';

export function WebsitesSettingsPage({ teamId }: { teamId: string }) {
  const { t, labels } = useMessages();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SectionHeader title={t(labels.websites)} />
      <WebsitesDataTable teamId={teamId} />
    </div>
  );
}
