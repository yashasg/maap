import { Tooltip } from '@grafana/ui';
import type { ReactNode } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import styles from '@/components/common/Links.module.css';
import { useMessages, useNavigation, useWebsiteNavItems } from '@/components/hooks';
import { ArrowLeft } from '@/components/icons';

export function WebsiteNav({
  websiteId,
  isCollapsed,
  onItemClick,
}: {
  websiteId: string;
  isCollapsed?: boolean;
  onItemClick?: () => void;
}) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();
  const { items, selectedKey } = useWebsiteNavItems(websiteId);

  function link(id: string, path: string, label: string, icon: ReactNode) {
    const item = (
      <Link
        key={id}
        href={path}
        onClick={onItemClick}
        className={styles.item}
        aria-label={label}
        aria-current={id === selectedKey ? 'page' : undefined}
        style={{ justifyContent: isCollapsed ? 'center' : undefined, minHeight: 36 }}
      >
        <IconLabel icon={icon} label={isCollapsed ? undefined : label} />
      </Link>
    );
    return isCollapsed ? (
      <Tooltip key={id} placement="right" content={label}>
        {item}
      </Tooltip>
    ) : (
      item
    );
  }

  return (
    <nav
      aria-label={t(labels.reports)}
      style={{ display: 'grid', gap: 8, marginTop: isCollapsed ? 8 : undefined }}
    >
      {link('back', renderUrl('/websites', false), t(labels.back), <ArrowLeft />)}
      {items.map(({ label, items: sectionItems }) => (
        <div key={label} style={{ display: 'grid', gap: 4, marginBottom: 4 }}>
          {!isCollapsed && <strong style={{ paddingInline: 12, marginTop: 8 }}>{label}</strong>}
          {sectionItems.map(({ id, path, label, icon }) => link(id, path, label, icon))}
        </div>
      ))}
    </nav>
  );
}
