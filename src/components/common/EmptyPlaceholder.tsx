import type { ReactNode } from 'react';

export interface EmptyPlaceholderProps {
  title?: string;
  description?: string;
  icon?: ReactNode;
  minHeight?: string;
  children?: ReactNode;
}

export function EmptyPlaceholder({
  title,
  description,
  icon,
  minHeight,
  children,
}: EmptyPlaceholderProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 20,
        height: '100%',
        width: '100%',
        minHeight,
      }}
    >
      {icon && <span style={{ color: 'var(--gf-text-secondary)' }}>{icon}</span>}
      {title && <strong style={{ fontSize: '1rem' }}>{title}</strong>}
      {description && (
        <div style={{ maxWidth: 560, color: 'var(--gf-text-secondary)', textAlign: 'center' }}>
          {description}
        </div>
      )}
      {children}
    </div>
  );
}
