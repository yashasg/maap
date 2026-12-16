import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import styles from './Links.module.css';

interface NavMenuData {
  id: string;
  label: string;
  icon?: any;
  path: string;
}

interface NavMenuItems {
  label?: string;
  items: NavMenuData[];
}

export interface NavMenuProps {
  items: NavMenuItems[];
  title?: string;
  selectedKey?: string;
  allowMinimize?: boolean;
  onItemClick?: () => void;
}

export function NavMenu({
  items = [],
  title,
  selectedKey,
  allowMinimize,
  onItemClick,
  ...props
}: NavMenuProps) {
  const renderItems = (items: NavMenuData[]) => {
    return items?.map(({ id, label, icon, path }) => {
      const isSelected = selectedKey === id;

      return (
        <Link
          key={id}
          href={path}
          onClick={onItemClick}
          className={styles.item}
          aria-current={isSelected ? 'page' : undefined}
        >
          <IconLabel icon={icon} label={label} />
        </Link>
      );
    });
  };

  return (
    <nav aria-label={title} style={{ display: 'grid', gap: 12, position: 'sticky' }}>
      {title && (
        <h2 style={{ padding: '8px 12px', fontSize: '1.125rem', fontWeight: 600 }}>{title}</h2>
      )}
      <div style={{ display: 'grid', gap: 12 }} {...props}>
        {items?.map(({ label, items }, index) => {
          if (label) {
            return (
              <div key={`${label}${index}`} style={{ display: 'grid', gap: 4, minHeight: 40 }}>
                <strong style={{ paddingInline: 12, marginTop: 8 }}>{label}</strong>
                {renderItems(items)}
              </div>
            );
          }
          return null;
        })}
      </div>
    </nav>
  );
}
