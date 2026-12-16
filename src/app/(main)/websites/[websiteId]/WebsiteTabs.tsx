import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import styles from '@/components/common/Links.module.css';
import { useMessages, useNavigation, useWebsite } from '@/components/hooks';
import { ChartPie, Clock, Eye, User } from '@/components/icons';
import { Lightning } from '@/components/svg';

export function WebsiteTabs() {
  const website = useWebsite();
  const { pathname, renderUrl } = useNavigation();
  const { t, labels } = useMessages();
  const resetParams = {
    search: undefined,
    page: undefined,
  };

  const links = [
    {
      id: 'overview',
      label: t(labels.overview),
      icon: <Eye />,
      path: '',
    },
    {
      id: 'events',
      label: t(labels.events),
      icon: <Lightning />,
      path: '/events',
    },
    {
      id: 'sessions',
      label: t(labels.sessions),
      icon: <User />,
      path: '/sessions',
    },
    {
      id: 'realtime',
      label: t(labels.realtime),
      icon: <Clock />,
      path: '/realtime',
    },
    {
      id: 'reports',
      label: t(labels.reports),
      icon: <ChartPie />,
      path: '/reports',
    },
  ];

  const selectedKey = links.find(({ path }) => path && pathname.includes(path))?.id || 'overview';

  return (
    <nav
      aria-label={t(labels.reports)}
      style={{ display: 'flex', marginBottom: 24, overflowX: 'auto' }}
    >
      {links.map(({ id, label, icon, path }) => {
        return (
          <Link
            key={id}
            className={styles.item}
            aria-current={selectedKey === id ? 'page' : undefined}
            href={renderUrl(`/websites/${website.id}${path}`, resetParams)}
          >
            <IconLabel icon={icon} label={label} />
          </Link>
        );
      })}
    </nav>
  );
}
