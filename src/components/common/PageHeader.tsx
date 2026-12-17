import type { ReactNode } from 'react';
import { LinkButton } from './LinkButton';
import styles from './Page.module.css';

export function PageHeader({
  title,
  titleSuffix,
  description,
  label,
  icon,
  showBorder = true,
  titleHref,
  className,
  children,
}: {
  title: ReactNode;
  titleSuffix?: ReactNode;
  description?: ReactNode;
  label?: ReactNode;
  icon?: ReactNode;
  showBorder?: boolean;
  titleHref?: string;
  allowEdit?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header
      className={[styles.header, className].filter(Boolean).join(' ')}
      style={{ borderBottom: showBorder ? '1px solid var(--gf-border-weak)' : undefined }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        {label}
        <div className={styles.titleRow}>
          {icon && (
            <span className={styles.icon} style={{ color: 'var(--gf-text-secondary)' }}>
              {icon}
            </span>
          )}
          {title && (
            <h2 className={styles.title}>
              {titleHref ? (
                <LinkButton href={titleHref} variant="quiet" style={{ fontWeight: 'inherit' }}>
                  {title}
                </LinkButton>
              ) : (
                title
              )}
            </h2>
          )}
          {titleSuffix && (
            <div style={{ display: 'flex', alignItems: 'center', flex: '1 1 8rem', minWidth: 0 }}>
              {titleSuffix}
            </div>
          )}
        </div>
        {description && (
          <span style={{ maxWidth: '65ch', color: 'var(--gf-text-secondary)' }}>{description}</span>
        )}
      </div>
      {children && <div className={styles.actions}>{children}</div>}
    </header>
  );
}
