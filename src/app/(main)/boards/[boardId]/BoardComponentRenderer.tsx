import { memo, Suspense } from 'react';
import { useFilterParameters } from '@/components/hooks/useFilterParameters';
import type { BoardComponentConfig } from '@/lib/types';
import { getComponentDefinition } from '../boardComponentRegistry';

function BoardComponentRendererComponent({
  config,
  websiteId,
  entityType,
  isPreview,
}: {
  config: BoardComponentConfig;
  websiteId?: string;
  entityType?: string;
  isPreview?: boolean;
}) {
  const definition = getComponentDefinition(config.type);
  const filters = useFilterParameters({ includePagination: false });

  if (!definition || (!websiteId && definition.requiresWebsite !== false)) {
    return (
      <div
        style={{
          display: 'grid',
          placeItems: 'center',
          width: '100%',
          height: '100%',
          color: 'var(--zen-fg-muted)',
        }}
      >
        {definition ? 'Select a website' : `Unknown component: ${config.type}`}
      </div>
    );
  }

  const Component =
    (entityType && definition.componentByEntityType?.[entityType]) || definition.component;

  // Reset query placeholders and chart state before showing a different audience.
  return (
    <Suspense fallback={<progress aria-label={`Loading ${definition.name}`} />}>
      <Component
        key={JSON.stringify(filters)}
        {...(websiteId ? { websiteId } : {})}
        {...(isPreview ? { isPreview } : {})}
        {...config.props}
      />
    </Suspense>
  );
}

export const BoardComponentRenderer = memo(
  BoardComponentRendererComponent,
  (prevProps, nextProps) =>
    prevProps.websiteId === nextProps.websiteId &&
    prevProps.entityType === nextProps.entityType &&
    prevProps.isPreview === nextProps.isPreview &&
    prevProps.config === nextProps.config,
);

BoardComponentRenderer.displayName = 'BoardComponentRenderer';
