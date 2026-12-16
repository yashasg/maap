import { NavLink } from '@/app/NavLink';
import { useMessages, useNavigation } from '@/components/hooks';
import { ArrowLeft, KeyRound, Settings2, ShieldCheck, UserCircle, Users } from '@/components/icons';

export function SettingsNav({
  isCollapsed,
  onItemClick,
}: {
  isCollapsed?: boolean;
  onItemClick?: () => void;
}) {
  const { t, labels } = useMessages();
  const { renderUrl, pathname } = useNavigation();

  const items = [
    {
      id: 'preferences',
      label: t(labels.preferences),
      path: renderUrl('/settings/preferences'),
      icon: <Settings2 />,
    },
    {
      id: 'profile',
      label: t(labels.profile),
      path: renderUrl('/settings/profile'),
      icon: <UserCircle />,
    },
    {
      id: 'teams',
      label: t(labels.teams),
      path: renderUrl('/settings/teams'),
      icon: <Users />,
    },
    {
      id: 'security',
      label: t(labels.security),
      path: renderUrl('/settings/security'),
      icon: <ShieldCheck />,
    },
    {
      id: 'api-keys',
      label: t(labels.apiKeys),
      path: renderUrl('/settings/api-keys'),
      icon: <KeyRound />,
    },
  ];

  const selectedKey = items.find(({ path }) => path && pathname.includes(path.split('?')[0]))?.id;

  return (
    <nav style={{ display: 'grid', gap: 4 }}>
      <NavLink
        path={renderUrl('/websites', false)}
        icon={<ArrowLeft />}
        label={t(labels.back)}
        collapsed={isCollapsed}
        onItemClick={onItemClick}
      />
      {!isCollapsed && <strong style={{ padding: '8px 12px' }}>{t(labels.settings)}</strong>}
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
