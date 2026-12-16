'use client';
import { BoardShareDialog } from '@/app/(main)/boards/[boardId]/BoardShareDialog';
import { BoardEditForm } from '@/app/(main)/boards/BoardEditForm';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useBoardQuery, useMessages, useNavigation } from '@/components/hooks';
import { ArrowLeft, LayoutDashboard } from '@/components/icons';

export function BoardEditPage({ boardId }: { boardId: string }) {
  const { data: board } = useBoardQuery(boardId);
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  return (
    <PageBody>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: 800,
          margin: '8px auto',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 24 }}>
          <Link href={renderUrl(`/boards/${boardId}`)}>
            <IconLabel icon={<ArrowLeft />} label="Board" />
          </Link>
        </div>
        <PageHeader
          title={board?.name || t(labels.untitled)}
          description={board?.description}
          icon={<LayoutDashboard />}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Panel>
            <BoardEditForm boardId={boardId} />
          </Panel>
          <Panel>
            <BoardShareDialog boardId={boardId} />
          </Panel>
        </div>
      </div>
    </PageBody>
  );
}
