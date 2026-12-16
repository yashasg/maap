import type { HTMLAttributes, ReactNode } from 'react';
import Link from '@/components/common/Link';
import { useMessages, useNavigation } from '@/components/hooks';
import { ExternalLink } from '@/components/icons';
import styles from './Links.module.css';

export interface FilterLinkProps extends HTMLAttributes<HTMLDivElement> {
  type: string;
  value: string;
  label?: string;
  icon?: ReactNode;
  externalUrl?: string;
  wrapEmptyLabel?: boolean;
}

export function FilterLink({
  type,
  value,
  label,
  externalUrl,
  icon,
  wrapEmptyLabel = true,
}: FilterLinkProps) {
  const { t, labels } = useMessages();
  const { updateParams, query } = useNavigation();
  const active = query[type] !== undefined;
  const selected = query[type] === value;

  return (
    <div
      className={styles.row}
      style={{ color: active && !selected ? 'var(--gf-text-secondary)' : undefined }}
    >
      {icon}
      {!value && (
        <span style={{ fontWeight: active && selected ? 'bold' : undefined }}>
          {wrapEmptyLabel ? `(${label || t(labels.unknown)})` : label || t(labels.unknown)}
        </span>
      )}
      {value && (
        <span
          title={label || value}
          className={styles.truncate}
          style={{ fontWeight: active && selected ? 'bold' : undefined }}
        >
          <Link href={updateParams({ [type]: `eq.${value}` })} replace>
            {label || value}
          </Link>
        </span>
      )}
      {externalUrl && (
        <a
          className={styles.external}
          aria-label={externalUrl}
          href={externalUrl}
          target="_blank"
          rel="noreferrer noopener"
        >
          <ExternalLink size={16} />
        </a>
      )}
    </div>
  );
}
