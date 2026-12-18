import { Text } from '@grafana/ui';
import { useCallback, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { Panel } from '@/components/common/Panel';
import { useBoard } from '@/components/hooks';
import { getBoardType, getResolvedComponentEntity, isOpenBoardType } from '@/lib/boards';
import type { BoardComponentConfig } from '@/lib/types';
import { BoardEntityBadge } from '../BoardEntityBadge';
import { getComponentDefinition } from '../boardComponentRegistry';
import { useBoardEntityAvailability } from '../useBoardEntityAvailability';
import { useBoardEntityBadgeProps } from '../useBoardEntityBadgeProps';
import { BoardComponentRenderer } from './BoardComponentRenderer';

const LOADING_HEIGHT = 220;

export function BoardViewColumn({
  component,
  showEntityBadge = true,
}: {
  component?: BoardComponentConfig;
  showEntityBadge?: boolean;
}) {
  const { board } = useBoard();
  const boardType = getBoardType(board);
  const definition = component ? getComponentDefinition(component.type) : undefined;
  const { entityType, entityId } = getResolvedComponentEntity(board, component);
  const [revealed, setRevealed] = useState(false);
  const ready = revealed || definition?.requiresWebsite === false;
  const activeId = ready ? entityId : undefined;
  const entityBadge = useBoardEntityBadgeProps(entityType, activeId, showEntityBadge);
  const { isLoading, isUnavailable } = useBoardEntityAvailability(entityType, activeId);

  const observe = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const { top, bottom, left, right } = node.getBoundingClientRect();
    if (
      typeof IntersectionObserver !== 'function' ||
      (top < window.innerHeight && bottom > 0 && left < window.innerWidth && right > 0)
    ) {
      setRevealed(true);
      return;
    }

    // Mount once, just ahead of scrolling. Leaving the viewport must not reset widget state.
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) setRevealed(true);
      },
      { rootMargin: `${LOADING_HEIGHT}px 0px` },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (!component || (!entityId && definition?.requiresWebsite !== false)) {
    return null;
  }

  const title = component.title;
  const description = component.description;

  const showBadge = showEntityBadge && isOpenBoardType(boardType) && !!entityBadge;

  return (
    <Panel height="100%">
      {(title || showBadge) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: title ? 'space-between' : 'flex-end',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {title && (
            <h2 style={{ overflowWrap: 'anywhere' }}>
              <Text variant="h6">{title}</Text>
            </h2>
          )}
          {showBadge && <BoardEntityBadge {...entityBadge} />}
        </div>
      )}
      {description && (
        <Text element="p" color="secondary">
          <span style={{ overflowWrap: 'anywhere' }}>{description}</span>
        </Text>
      )}
      <div
        ref={ready ? undefined : observe}
        role="group"
        aria-label={title || definition?.name}
        tabIndex={ready ? -1 : 0}
        onFocus={ready ? undefined : () => setRevealed(true)}
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          minHeight: !ready || isLoading ? LOADING_HEIGHT : 0,
        }}
      >
        {ready &&
          !isLoading &&
          (isUnavailable ? (
            <Empty message="Selected item is no longer available." />
          ) : (
            <BoardComponentRenderer
              config={component}
              websiteId={entityId}
              entityType={entityType}
            />
          ))}
      </div>
    </Panel>
  );
}
