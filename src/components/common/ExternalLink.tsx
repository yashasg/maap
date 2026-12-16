import type { ReactNode } from 'react';
import Link, { type LinkProps } from '@/components/common/Link';
import { ExternalLink as LinkIcon } from '@/components/icons';
import styles from './Links.module.css';

export function ExternalLink({
  href,
  children,
  prefetch = false,
  ...props
}: LinkProps & { href: string; children: ReactNode }) {
  return (
    <span className={styles.row}>
      <span title={href} className={styles.truncate}>
        <Link {...props} href={href} target="_blank" prefetch={prefetch}>
          {children}
        </Link>
      </span>
      <LinkIcon size={16} style={{ flexShrink: 0, color: 'var(--gf-text-secondary)' }} />
    </span>
  );
}
