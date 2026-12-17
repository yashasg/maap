'use client';
import { Dropdown, Menu } from '@grafana/ui';
import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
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
} from '@/components/icons';
import { AppReportControls } from './AppReportControls';
import styles from './AppReports.module.css';
import { type AppReport, manageReports, reportGroups, reportLabelKey } from './sections';

const groupIcons = {
  Overview: CircleGauge,
  Customers: Users,
  Metrics: ChartNoAxesCombined,
  Explore: Compass,
  Dashboards: LayoutDashboard,
};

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
  const labelFor = (slug: AppReport) => t(reportLabelKey(slug));
  const groups = Object.entries(reportGroups).map(([group, items]) => {
    const Icon = groupIcons[group as keyof typeof groupIcons];
    return {
      label: t(group),
      icon: <Icon size={16} aria-hidden />,
      items: items.map(slug => ({ id: slug, label: labelFor(slug), path: href(slug) })),
    };
  });
  const manageItems = manageReports.map(slug => ({
    id: slug,
    label: labelFor(slug),
    path: href(slug),
  }));
  return (
    <ReportNav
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
  groups,
  manageLabel,
  manageItems,
  selectedKey,
  navigationLabel,
  children,
  controls,
  header,
}: {
  groups: {
    label: string;
    icon: ReactNode;
    items: { id: string; label: string; path: string }[];
  }[];
  manageLabel?: string;
  manageItems?: { id: string; label: string; path: string }[];
  selectedKey?: string;
  navigationLabel: string;
  children: ReactNode;
  controls?: ReactNode;
  header?: ReactNode;
}) {
  const { router } = useNavigation();
  const t = useTranslations('appReportsNav');
  const locale = useLocale();
  const reportLanguage = manageItems ? t('language') : undefined;
  const activeGroup = groups.find(group => group.items.some(item => item.id === selectedKey));
  const activeManageItem = manageItems?.find(item => item.id === selectedKey);
  const siblings = activeGroup?.items ?? [];
  const hasSidebar = siblings.length > 1;
  const tabs = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!selectedKey) return;
    const tracks = [tabs.current, side.current];
    const reveal = () => {
      for (const track of tracks) {
        if (!track || track.scrollWidth <= track.clientWidth) continue;
        const active = track.querySelector('[aria-current]')?.getBoundingClientRect();
        if (!active) continue;
        const bounds = track.getBoundingClientRect();
        if (active.left < bounds.left) track.scrollLeft += Math.floor(active.left - bounds.left);
        else if (active.right > bounds.right)
          track.scrollLeft += Math.ceil(active.right - bounds.right);
      }
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    for (const track of tracks) if (track) observer.observe(track);
    return () => observer.disconnect();
  }, [selectedKey]);

  return (
    <div className={styles.shell}>
      {header}
      <nav className={styles.tabs} aria-label={navigationLabel} lang={reportLanguage}>
        <div ref={tabs} className={styles.tabsTrack}>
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
            <Dropdown
              placement="bottom-end"
              overlay={
                <Menu ariaLabel={manageLabel} style={{ minWidth: '10rem' }}>
                  {manageItems.map(item => (
                    <Menu.Item
                      key={item.id}
                      role="menuitemradio"
                      label={item.label}
                      ariaChecked={item.id === selectedKey}
                      active={item.id === selectedKey}
                      onClick={() => router.push(item.path)}
                    />
                  ))}
                </Menu>
              }
            >
              <button
                type="button"
                lang={locale}
                aria-haspopup="menu"
                className={styles.manageTrigger}
                aria-current={activeManageItem ? 'location' : undefined}
              >
                <Settings size={16} aria-hidden />
                {manageLabel}
                <ChevronDown size={14} className={styles.chevron} aria-hidden />
              </button>
            </Dropdown>
          )}
        </div>
      </nav>
      {controls}
      <div className={`${styles.reportBody} ${hasSidebar ? styles.columns : ''}`}>
        {hasSidebar && (
          <nav
            ref={side}
            lang={reportLanguage}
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
