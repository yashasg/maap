import { IconLabel } from '@/components/common/IconLabel';
import { LinkButton } from '@/components/common/LinkButton';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';
import { Edit, LayoutDashboard } from '@/components/icons';
import { getBoardEntity } from '@/lib/boards';
import { BoardCloneButton } from '../BoardCloneButton';
import { BoardEntityBadge } from '../BoardEntityBadge';
import { useBoardEntityBadgeProps } from '../useBoardEntityBadgeProps';

export function BoardViewHeader({
  showActions = true,
  showEntityBadge = true,
}: {
  showActions?: boolean;
  showEntityBadge?: boolean;
}) {
  const { board } = useBoard();
  const { renderUrl } = useNavigation();
  const { t, labels } = useMessages();
  const { entityType, entityId } = getBoardEntity(board);
  const entityBadge = useBoardEntityBadgeProps(entityType, entityId, showEntityBadge);

  return (
    <PageHeader
      title={board?.name}
      description={board?.description}
      titleSuffix={
        showEntityBadge &&
        entityId && (
          <div style={{ display: 'flex', minHeight: 32 }}>
            {entityBadge && <BoardEntityBadge {...entityBadge} />}
          </div>
        )
      }
    >
      {showActions && board?.id && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <LinkButton href={renderUrl(`/boards/${board.id}/design`, false)}>
            <IconLabel icon={<LayoutDashboard />}>{t(labels.design)}</IconLabel>
          </LinkButton>
          <LinkButton href={renderUrl(`/boards/${board.id}/edit`, false)}>
            <IconLabel icon={<Edit />}>{t(labels.edit)}</IconLabel>
          </LinkButton>
          <BoardCloneButton boardId={board.id} showLabel />
        </div>
      )}
    </PageHeader>
  );
}
