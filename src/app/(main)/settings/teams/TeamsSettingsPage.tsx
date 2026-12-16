'use client';
import { TeamsDataTable } from '@/app/(main)/teams/TeamsDataTable';
import { TeamsHeader } from '@/app/(main)/teams/TeamsHeader';
import { Panel } from '@/components/common/Panel';

export function TeamsSettingsPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <TeamsHeader />
      <Panel>
        <TeamsDataTable />
      </Panel>
    </div>
  );
}
