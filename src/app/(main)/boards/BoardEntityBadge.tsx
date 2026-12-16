import { Favicon } from '@/components/common/Favicon';
import { Grid2x2, Link } from '@/components/icons';
import type { BoardEntityType } from '@/lib/boards';

export function BoardEntityBadge({
  type,
  name,
  domain,
}: {
  type: BoardEntityType;
  name: string;
  domain?: string;
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '4px 8px',
        border: '1px solid var(--zen-border)',
        borderRadius: 4,
        overflowWrap: 'anywhere',
      }}
    >
      {type === 'pixel' ? (
        <Grid2x2 size={16} aria-hidden />
      ) : type === 'link' ? (
        <Link size={16} aria-hidden />
      ) : (
        <Favicon domain={domain} />
      )}
      {name}
    </span>
  );
}
