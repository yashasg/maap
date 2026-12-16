import { Button, useTheme2 } from '@grafana/ui';
import { NavLink } from '@/app/NavLink';
import { useMessages, useNavigation, useShare } from '@/components/hooks';
import {
  AlignEndHorizontal,
  Clock,
  Eye,
  Moon,
  PanelLeft,
  Sheet,
  Sun,
  Tag,
  User,
} from '@/components/icons';
import { LanguageButton } from '@/components/input/LanguageButton';
import { PreferencesButton } from '@/components/input/PreferencesButton';
import { Funnel, Gauge, Lightning, Magnet, Money, Network, Path, Target } from '@/components/svg';
import { allowShareFilter, excludeShareFilterParam } from '@/lib/share';
import { buildPath } from '@/lib/url';
import { ShareBranding } from './ShareBranding';

export function ShareNav({
  collapsed,
  onCollapse,
  onToggleTheme,
  onItemClick,
}: {
  collapsed?: boolean;
  onToggleTheme?: () => void;
  onCollapse?: (collapsed: boolean) => void;
  onItemClick?: () => void;
}) {
  const share = useShare();
  const { t, labels } = useMessages();
  const { pathname, query } = useNavigation();
  const { slug, parameters } = share;
  const allowFilter = allowShareFilter(parameters);
  const { colors, isDark } = useTheme2();

  const renderPath = (path: string) =>
    buildPath(`/share/${slug}${path}`, {
      ...Object.fromEntries(
        Object.entries(query).filter(([key]) => {
          return allowFilter || !excludeShareFilterParam(key);
        }),
      ),
      event: undefined,
      compare: undefined,
      theme: undefined,
      view: undefined,
      unit: undefined,
      excludeBounce: undefined,
    });

  const allItems = [
    {
      section: 'traffic',
      label: t(labels.traffic),
      items: [
        { id: 'overview', label: t(labels.overview), icon: <Eye />, path: renderPath('') },
        { id: 'events', label: t(labels.events), icon: <Lightning />, path: renderPath('/events') },
        {
          id: 'sessions',
          label: t(labels.sessions),
          icon: <User />,
          path: renderPath('/sessions'),
        },
        {
          id: 'compare',
          label: t(labels.compare),
          icon: <AlignEndHorizontal />,
          path: renderPath('/compare'),
        },
        {
          id: 'breakdown',
          label: t(labels.breakdown),
          icon: <Sheet />,
          path: renderPath('/breakdown'),
        },
      ],
    },
    {
      section: 'behavior',
      label: t(labels.behavior),
      items: [
        { id: 'goals', label: t(labels.goals), icon: <Target />, path: renderPath('/goals') },
        { id: 'funnels', label: t(labels.funnels), icon: <Funnel />, path: renderPath('/funnels') },
        {
          id: 'journeys',
          label: t(labels.journeys),
          icon: <Path />,
          path: renderPath('/journeys'),
        },
        {
          id: 'retention',
          label: t(labels.retention),
          icon: <Magnet />,
          path: renderPath('/retention'),
        },
      ],
    },
    {
      section: 'growth',
      label: t(labels.growth),
      items: [
        { id: 'utm', label: t(labels.utm), icon: <Tag />, path: renderPath('/utm') },
        { id: 'revenue', label: t(labels.revenue), icon: <Money />, path: renderPath('/revenue') },
        {
          id: 'attribution',
          label: t(labels.attribution),
          icon: <Network />,
          path: renderPath('/attribution'),
        },
      ],
    },
    {
      section: 'monitoring',
      label: t(labels.monitoring),
      items: [
        {
          id: 'realtime',
          label: t(labels.realtime),
          icon: <Clock />,
          path: renderPath('/realtime'),
        },
        {
          id: 'performance',
          label: t(labels.performance),
          icon: <Gauge />,
          path: renderPath('/performance'),
        },
      ],
    },
  ];

  // Filter items based on parameters
  const items = allItems
    .map(section => ({
      label: section.label,
      items: section.items.filter(item => parameters[item.id] === true),
    }))
    .filter(section => section.items.length > 0);

  const selectedKey = items
    .flatMap(e => e.items)
    .find(({ path }) => path && pathname.endsWith(path.split('?')[0]))?.id;

  const isMobile = !!onItemClick;

  return (
    <aside
      style={{
        display: 'flex',
        flexDirection: 'column',
        position: isMobile ? undefined : 'fixed',
        padding: collapsed ? '12px 4px' : '12px',
        width: isMobile ? '100%' : collapsed ? 60 : 240,
        height: '100dvh',
        borderInlineEnd: isMobile ? undefined : `1px solid ${colors.border.weak}`,
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
        }}
      >
        {!collapsed && <ShareBranding size="md" />}
        {!isMobile && (
          <Button
            fill="text"
            variant="secondary"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            onClick={() => onCollapse?.(!collapsed)}
          >
            <PanelLeft size={16} aria-hidden />
          </Button>
        )}
      </header>
      <nav style={{ flexGrow: 1, marginTop: 8, overflowY: 'auto' }}>
        {items.map(({ label: sectionLabel, items: sectionItems }) => (
          <div key={sectionLabel} style={{ display: 'grid', gap: 4, marginBottom: 8 }}>
            {!collapsed && <strong style={{ padding: '8px 12px' }}>{sectionLabel}</strong>}
            {sectionItems.map(({ id, path, label, icon }) => (
              <NavLink
                key={id}
                path={path}
                label={label}
                icon={icon}
                collapsed={collapsed}
                selected={selectedKey === id}
                onItemClick={onItemClick}
              />
            ))}
          </div>
        ))}
      </nav>
      <div
        style={{
          display: 'flex',
          flexDirection: collapsed ? 'column' : 'row',
          alignItems: 'center',
          gap: collapsed ? 8 : 0,
        }}
      >
        {onToggleTheme && (
          <Button
            variant="secondary"
            fill="text"
            aria-label={t(labels.theme)}
            aria-pressed={isDark}
            onClick={onToggleTheme}
          >
            {isDark ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          </Button>
        )}
        <LanguageButton />
        <PreferencesButton />
      </div>
    </aside>
  );
}
