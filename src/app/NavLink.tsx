import { Tooltip } from '@grafana/ui';
import type { ReactNode } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import styles from '@/components/common/Links.module.css';

export function NavLink({
  path,
  label,
  icon,
  collapsed,
  selected,
  onItemClick,
}: {
  path: string;
  label: string;
  icon: ReactNode;
  collapsed?: boolean;
  selected?: boolean;
  onItemClick?: () => void;
}) {
  const link = (
    <Link
      href={path}
      className={styles.item}
      onClick={onItemClick}
      aria-label={collapsed ? label : undefined}
      aria-current={selected ? 'page' : undefined}
      style={{ minHeight: 40, justifyContent: collapsed ? 'center' : undefined }}
    >
      <IconLabel icon={icon} label={collapsed ? undefined : label} />
    </Link>
  );
  return collapsed ? (
    <Tooltip content={label} placement="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}
