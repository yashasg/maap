'use client';
import { Menu, MenuItem, MenuTrigger, Popover, useTheme } from '@umami/react-zen';
import { useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode } from 'react';
import Link from '@/components/common/Link';
import { useMessages, useNavigation, useWebsiteNavItems } from '@/components/hooks';
import { clearDashboardFilters } from '@/components/hooks/useFilterScope';
import {
  ChartNoAxesCombined,
  ChevronDown,
  CircleGauge,
  Compass,
  LayoutDashboard,
  Settings,
  Users,
  Wrench,
} from '@/components/icons';
import { overviewColors } from '@/lib/app-settings';
import { AppReportControls } from './AppReportControls';
import styles from './AppReports.module.css';
import { type AppReport, manageReports, reportGroups } from './sections';

const groupIcons = {
  Overview: CircleGauge,
  Customers: Users,
  Metrics: ChartNoAxesCombined,
  Explore: Compass,
  Dashboards: LayoutDashboard,
};

const manageIcons = {
  setup: Wrench,
  settings: Settings,
};

const slugLabelKeys: Partial<Record<AppReport, string>> = {
  overview: 'Overview',
  dashboards: 'Dashboards',
  notebooks: 'Notebooks',
  setup: 'Setup',
  settings: 'Settings',
};

function overviewStyle(dark: boolean) {
  const colors = overviewColors(dark);
  return {
    color: colors.text,
    '--zen-fg': colors.text,
    '--zen-fg-muted': colors.muted,
    '--zen-primary': colors.primary,
    '--zen-primary-fg': colors.onPrimary,
    '--zen-focus-ring': colors.primary,
    '--zen-border': colors.border,
    '--zen-surface': colors.surface,
    '--zen-surface-raised': colors.raised,
    '--zen-surface-sunken': colors.canvas,
    '--report-test-bg': colors.secondary,
    '--report-test-fg': colors.onSecondary,
    '--report-test-label': dark ? colors.secondary : colors.onSecondary,
  };
}

export function AppReportNav({
  websiteId,
  screen,
  children,
  controls,
  header,
}: {
  websiteId: string;
  screen: AppReport;
  children: ReactNode;
  controls?: ReactNode;
  header?: ReactNode;
}) {
  const { query, renderUrl } = useNavigation();
  const dark = useTheme(state => state.theme === 'dark');
  const leavingDashboard =
    screen === 'dashboards' ? { ...clearDashboardFilters(query), dashboardId: undefined } : {};
  const { t: tMsg, labels } = useMessages();
  const t = useTranslations('appReportsNav');
  const href = (slug: string) =>
    renderUrl(`/websites/${websiteId}/app-reports/${slug}`, {
      ...(slug !== 'dashboards' && leavingDashboard),
      page: undefined,
      search: undefined,
    });
  const labelFor = (slug: AppReport) => t(slugLabelKeys[slug] ?? slug);
  const groups = Object.entries(reportGroups).map(([group, items]) => {
    const Icon = groupIcons[group as keyof typeof groupIcons];
    return {
      label: t(group),
      icon: <Icon size={16} aria-hidden />,
      items: items.map(slug => ({ id: slug, label: labelFor(slug), path: href(slug) })),
    };
  });
  const manageItems = manageReports.map(slug => {
    const Icon = manageIcons[slug];
    return {
      id: slug,
      label: labelFor(slug),
      icon: <Icon size={16} aria-hidden />,
      path: href(slug),
    };
  });
  return (
    <ReportNav
      style={screen === 'overview' ? overviewStyle(dark) : undefined}
      groups={groups}
      manageLabel={tMsg(labels.manage)}
      manageItems={manageItems}
      selectedKey={screen}
      navigationLabel={t('navigation')}
      header={header}
      controls={controls}
    >
      {children}
    </ReportNav>
  );
}

export function WebsiteReportNav({
  websiteId,
  children,
  header,
}: {
  websiteId: string;
  children: ReactNode;
  header: ReactNode;
}) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const { items, selectedKey, renderPath } = useWebsiteNavItems(websiteId);
  const settings = pathname.replace(/\/+$/, '').endsWith('/settings');
  const groups = [
    ...items.map(group => ({ ...group, icon: group.items[0].icon })),
    {
      label: t(labels.settings),
      icon: <Settings size={16} aria-hidden />,
      items: [{ id: 'settings', label: t(labels.settings), path: renderPath('/settings') }],
    },
  ];
  const sessionDetail = /\/(?:sessions|replays)\/[^/]+\/?$/.test(pathname);
  return (
    <ReportNav
      groups={groups}
      selectedKey={settings ? 'settings' : selectedKey}
      navigationLabel={t(labels.reports)}
      header={header}
      controls={
        !settings && (
          <AppReportControls
            websiteId={websiteId}
            allowDateFilter={
              !sessionDetail &&
              !['retention', 'segments', 'cohorts', 'realtime'].includes(selectedKey)
            }
            allowCompare={selectedKey === 'compare'}
          />
        )
      }
    >
      {children}
    </ReportNav>
  );
}

function ReportNav({
  style,
  groups,
  manageLabel,
  manageItems,
  selectedKey,
  navigationLabel,
  children,
  controls,
  header,
}: {
  style?: CSSProperties;
  groups: {
    label: string;
    icon: ReactNode;
    items: { id: string; label: string; path: string }[];
  }[];
  manageLabel?: string;
  manageItems?: { id: string; label: string; icon: ReactNode; path: string }[];
  selectedKey?: string;
  navigationLabel: string;
  children: ReactNode;
  controls?: ReactNode;
  header?: ReactNode;
}) {
  const { router } = useNavigation();
  const t = useTranslations('appReportsNav');
  const activeGroup = groups.find(group => group.items.some(item => item.id === selectedKey));
  const activeManageItem = manageItems?.find(item => item.id === selectedKey);
  const siblings = activeGroup?.items ?? [];
  const hasSidebar = siblings.length > 1;
  return (
    <div className={styles.shell} style={style}>
      {header}
      <nav className={styles.tabs} aria-label={navigationLabel}>
        <div className={styles.tabsTrack}>
          {groups.map(group => {
            const item = group.items.find(item => item.id === selectedKey) ?? group.items[0];
            return (
              <Link
                key={group.label}
                href={item.path}
                aria-current={group === activeGroup ? 'location' : undefined}
              >
                {group.icon}
                {group.label}
              </Link>
            );
          })}
          {manageItems && manageItems.length > 0 && manageLabel && (
            <MenuTrigger>
              <button
                type="button"
                className={styles.manageTrigger}
                aria-current={activeManageItem ? 'location' : undefined}
              >
                <Settings size={16} aria-hidden />
                {manageLabel}
                <ChevronDown size={14} className={styles.chevron} aria-hidden />
              </button>
              <Popover side="bottom" align="end">
                <Menu
                  aria-label={manageLabel}
                  selectionMode="single"
                  selectedKeys={activeManageItem ? [activeManageItem.id] : []}
                  style={{ minWidth: '10rem' }}
                >
                  {manageItems.map(item => (
                    <MenuItem
                      key={item.id}
                      id={item.id}
                      icon={item.icon}
                      onAction={() => router.push(item.path)}
                    >
                      {item.label}
                    </MenuItem>
                  ))}
                </Menu>
              </Popover>
            </MenuTrigger>
          )}
        </div>
      </nav>
      {controls}
      <div className={`${styles.reportBody} ${hasSidebar ? styles.columns : ''}`}>
        {hasSidebar && (
          <nav
            aria-label={t('section-navigation', { group: activeGroup.label })}
            className={styles.side}
          >
            {siblings.map(item => (
              <Link
                key={item.id}
                href={item.path}
                aria-current={item.id === selectedKey ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
