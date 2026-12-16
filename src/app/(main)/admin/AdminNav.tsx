import { NavLink } from '@/app/NavLink';
import { useMessages, useNavigation } from '@/components/hooks';
import { ArrowLeft, Globe, ShieldCheck, User, Users } from '@/components/icons';

export function AdminNav({
  onItemClick,
  isCollapsed,
}: {
  onItemClick?: () => void;
  isCollapsed?: boolean;
}) {
  const { t, labels } = useMessages();
  const { pathname, renderUrl } = useNavigation();

  const items = [
    {
      id: 'users',
      label: t(labels.users),
      path: '/admin/users',
      icon: <User />,
    },
    {
      id: 'websites',
      label: t(labels.websites),
      path: '/admin/websites',
      icon: <Globe />,
    },
    {
      id: 'teams',
      label: t(labels.teams),
      path: '/admin/teams',
      icon: <Users />,
    },
    {
      id: 'security',
      label: t(labels.security),
      path: '/admin/security',
      icon: <ShieldCheck />,
    },
  ];

  const selectedKey = items.find(({ path }) => pathname.startsWith(path))?.id;

  return (
    <nav style={{ display: 'grid', gap: 4 }}>
      <NavLink
        path={renderUrl('/websites', false)}
        icon={<ArrowLeft />}
        label={t(labels.back)}
        collapsed={isCollapsed}
        onItemClick={onItemClick}
      />
      {!isCollapsed && <strong style={{ padding: '8px 12px' }}>{t(labels.manage)}</strong>}
      {items.map(({ id, path, label, icon }) => (
        <NavLink
          key={id}
          path={path}
          label={label}
          icon={icon}
          collapsed={isCollapsed}
          selected={selectedKey === id}
          onItemClick={onItemClick}
        />
      ))}
    </nav>
  );
}
