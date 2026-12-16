import { Button, Modal } from '@grafana/ui';
import { useMemo, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { Panel } from '@/components/common/Panel';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';
import { Pencil, Plus, X } from '@/components/icons';
import { getBoardEntity, getBoardType, getResolvedComponentEntity } from '@/lib/boards';
import type { BoardComponentConfig } from '@/lib/types';
import { getComponentDefinition } from '../boardComponentRegistry';
import { useBoardEntityAvailability } from '../useBoardEntityAvailability';
import { BoardComponentRenderer } from './BoardComponentRenderer';
import { BoardComponentSelect } from './BoardComponentSelect';
import styles from './BoardEdit.module.css';

export function BoardEditColumn({
  id,
  component,
  canEdit,
  onRemove,
  onSetComponent,
  canRemove = true,
}: {
  id: string;
  component?: BoardComponentConfig;
  canEdit: boolean;
  onRemove: (id: string) => void;
  onSetComponent: (id: string, config: BoardComponentConfig | null) => void;
  canRemove?: boolean;
}) {
  const [showSelect, setShowSelect] = useState(false);
  const { board } = useBoard();
  const { t, labels } = useMessages();
  const { teamId } = useNavigation();
  const boardType = getBoardType(board);
  const { entityType: boardEntityType, entityId: boardEntityId } = getBoardEntity(board);
  const definition = component ? getComponentDefinition(component.type) : undefined;
  const { entityType, entityId } = getResolvedComponentEntity(board, component);
  const { isLoading, isUnavailable } = useBoardEntityAvailability(entityType, entityId);
  const renderedComponent = useMemo(() => {
    if (
      !component ||
      (!entityId && definition?.requiresWebsite !== false) ||
      isLoading ||
      isUnavailable
    ) {
      return null;
    }

    return (
      <BoardComponentRenderer config={component} websiteId={entityId} entityType={entityType} />
    );
  }, [component, definition?.requiresWebsite, entityId, entityType, isLoading, isUnavailable]);

  const handleSelect = (config: BoardComponentConfig) => {
    onSetComponent(id, config);
    setShowSelect(false);
  };

  const hasComponent = !!component;
  const canRemoveAction = hasComponent || canRemove;
  const title = component?.title;
  const description = component?.description;

  const handleRemove = () => {
    if (hasComponent) {
      onSetComponent(id, null);
    } else {
      onRemove(id);
    }
  };

  return (
    <Panel
      title={title}
      description={description}
      width="100%"
      height="100%"
      position="relative"
      className={styles.column}
    >
      {canEdit && (
        <div className={styles.columnActions} data-filled={hasComponent || undefined}>
          <Button
            fill="outline"
            aria-label={t(hasComponent ? labels.edit : labels.selectComponent)}
            tooltip={t(hasComponent ? labels.edit : labels.selectComponent)}
            onClick={() => setShowSelect(true)}
          >
            {hasComponent ? <Pencil size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
          </Button>
          {canRemoveAction && (
            <Button
              fill="outline"
              aria-label={t(labels.remove)}
              tooltip={t(labels.remove)}
              onClick={handleRemove}
            >
              <X size={16} aria-hidden />
            </Button>
          )}
        </div>
      )}
      {renderedComponent && (
        <div style={{ minHeight: 0, width: '100%', height: '100%', overflow: 'auto' }}>
          {renderedComponent}
        </div>
      )}
      {!isLoading && component && entityId && isUnavailable && (
        <Empty message="Selected item is no longer available." />
      )}
      {showSelect && (
        <Modal
          isOpen
          title={t(labels.selectComponent)}
          onDismiss={() => setShowSelect(false)}
          className={styles.editor}
        >
          <BoardComponentSelect
            teamId={teamId}
            boardType={boardType}
            boardEntityType={boardEntityType}
            boardEntityId={boardEntityId}
            initialConfig={component}
            onSelect={handleSelect}
            onClose={() => setShowSelect(false)}
          />
        </Modal>
      )}
    </Panel>
  );
}
