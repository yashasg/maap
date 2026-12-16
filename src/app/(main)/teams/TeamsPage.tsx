'use client';
import { TeamsDataTable } from '@/app/(main)/teams/TeamsDataTable';
import { TeamsHeader } from '@/app/(main)/teams/TeamsHeader';
import { PageBody } from '@/components/common/PageBody';
import { Panel } from '@/components/common/Panel';

export function TeamsPage() {
  return (
    <PageBody>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <TeamsHeader />
        <Panel>
          <TeamsDataTable />
        </Panel>
      </div>
    </PageBody>
  );
}
