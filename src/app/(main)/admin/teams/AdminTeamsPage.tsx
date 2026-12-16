'use client';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { TeamsAddButton } from '../../teams/TeamsAddButton';
import { AdminTeamsDataTable } from './AdminTeamsDataTable';

export function AdminTeamsPage() {
  const { t, labels } = useMessages();

  const handleSave = () => {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, margin: 8 }}>
      <PageHeader title={t(labels.teams)}>
        <TeamsAddButton onSave={handleSave} isAdmin={true} />
      </PageHeader>
      <Panel>
        <AdminTeamsDataTable />
      </Panel>
    </div>
  );
}
