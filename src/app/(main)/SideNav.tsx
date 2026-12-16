import { Button, useTheme2 } from '@grafana/ui';
import { AdminNav } from '@/app/(main)/admin/AdminNav';
import { SettingsNav } from '@/app/(main)/settings/SettingsNav';
import { WebsiteNav } from '@/app/(main)/websites/[websiteId]/WebsiteNav';
import { NavLink } from '@/app/NavLink';
import { IconLabel } from '@/components/common/IconLabel';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import styles from '@/components/common/OverlayScrollArea.module.css';
import { useGlobalState, useMessages, useNavigation } from '@/components/hooks';
import {
  Globe,
  Grid2x2,
  LayoutDashboard,
  LinkIcon,
  PanelLeft,
  PanelsLeftBottom,
} from '@/components/icons';
import { UserButton } from '@/components/input/UserButton';
import { Logo } from '@/components/svg';

export function SideNav() {
  const { colors, shape } = useTheme2();
  const { t, labels } = useMessages();
  const { pathname, renderUrl, websiteId, teamId } = useNavigation();
  const [isCollapsed, setIsCollapsed] = useGlobalState('sidenav-collapsed', false);

  const links = [
    ...(!teamId
      ? [
          {
            id: 'dashboard',
            label: t(labels.dashboard),
            path: '/dashboard',
            icon: <PanelsLeftBottom />,
          },
        ]
      : []),
    {
      id: 'boards',
      label: t(labels.boards),
      path: '/boards',
      icon: <LayoutDashboard />,
    },
    {
      id: 'websites',
      label: t(labels.websites),
      path: '/websites',
      icon: <Globe />,
    },
    {
      id: 'links',
      label: t(labels.links),
      path: '/links',
      icon: <LinkIcon />,
    },
    {
      id: 'pixels',
      label: t(labels.pixels),
      path: '/pixels',
      icon: <Grid2x2 />,
    },
  ];

  return (
    <aside
      style={{
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        minHeight: 0,
        background: colors.background.primary,
        border: `1px solid ${colors.border.weak}`,
        borderRadius: shape.radius.sm,
        padding: 8,
        margin: 8,
        width: isCollapsed ? 60 : 240,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'space-between',
          minHeight: 40,
        }}
      >
        {!isCollapsed && (
          <IconLabel icon={<Logo />}>
            <strong>maap</strong>
          </IconLabel>
        )}
        <Button
          variant="secondary"
          fill="text"
          aria-label="Toggle sidebar"
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed(!isCollapsed)}
        >
          <PanelLeft size={16} aria-hidden />
        </Button>
      </div>
      <OverlayScrollArea
        showScrollIndicators
        className={isCollapsed ? styles.collapsed : undefined}
        style={{ flexGrow: 1, minHeight: 0 }}
      >
        {websiteId ? (
          <WebsiteNav websiteId={websiteId} isCollapsed={isCollapsed} />
        ) : pathname.includes('/settings') ? (
          <SettingsNav isCollapsed={isCollapsed} />
        ) : pathname.includes('/admin') ? (
          <AdminNav isCollapsed={isCollapsed} />
        ) : (
          <nav style={{ display: 'grid', gap: 8 }}>
            {links.map(({ id, path, label, icon }) => {
              const href = renderUrl(path, false);
              return (
                <NavLink
                  key={id}
                  path={href}
                  label={label}
                  icon={icon}
                  selected={pathname.startsWith(href)}
                  collapsed={isCollapsed}
                />
              );
            })}
          </nav>
        )}
      </OverlayScrollArea>
      <div
        style={{
          display: 'flex',
          paddingTop: 8,
          justifyContent: isCollapsed ? 'center' : undefined,
        }}
      >
        <UserButton showText={!isCollapsed} />
      </div>
    </aside>
  );
}
