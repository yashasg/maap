'use client';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { AdminWebsitesDataTable } from './AdminWebsitesDataTable';

export function AdminWebsitesPage() {
  const { t, labels } = useMessages();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, margin: 8 }}>
      <PageHeader title={t(labels.websites)} />
      <Panel>
        <AdminWebsitesDataTable />
      </Panel>
    </div>
  );
}
