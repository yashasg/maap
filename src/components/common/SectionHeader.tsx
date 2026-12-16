import type { HTMLAttributes, ReactNode } from 'react';
import styles from './Page.module.css';

export function SectionHeader({
  title,
  description,
  icon,
  children,
  allowEdit,
  style,
  ...props
}: {
  title?: string;
  description?: string;
  icon?: ReactNode;
  allowEdit?: boolean;
  className?: string;
  children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        minHeight: 60,
        ...style,
      }}
    >
      <div className={styles.titleRow}>
        {icon && <span className={styles.icon}>{icon}</span>}
        {title && <h2 style={{ fontSize: 18, lineHeight: '22px' }}>{title}</h2>}
        {description && <span style={{ color: 'var(--gf-text-secondary)' }}>{description}</span>}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{children}</div>
    </div>
  );
}
