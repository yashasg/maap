'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { WebsiteHeader } from '@/app/(main)/websites/[websiteId]/WebsiteHeader';
import { WebsiteProvider } from '@/app/(main)/websites/WebsiteProvider';
import {
  BoardViewPage,
  LinkPage,
  PixelPage,
  sharedReports,
  WebsitePage,
} from '@/app/analyticsPages';
import { PageBody } from '@/components/common/PageBody';
import { useShare } from '@/components/hooks';
import { useTheme } from '@/components/hooks/useTheme';
import { MobileMenuButton } from '@/components/input/MobileMenuButton';
import { ENTITY_TYPE } from '@/lib/constants';
import { getShareTheme } from '@/lib/share';
import { ShareFooter } from './ShareFooter';
import { ShareNav } from './ShareNav';
import styles from './SharePage.module.css';

const PAGE_COMPONENTS: Record<string, typeof WebsitePage> = {
  '': WebsitePage,
  overview: WebsitePage,
  ...sharedReports,
};

function getSharePath(pathname: string) {
  const segments = pathname.split('/');
  const firstSegment = segments[3];

  // If first segment looks like a domain name, skip it
  if (firstSegment?.includes('.')) {
    return segments[4];
  }

  return firstSegment;
}

export function SharePage() {
  const [navCollapsed, setNavCollapsed] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('share:navCollapsed') === 'true',
  );

  const handleCollapse = (value: boolean) => {
    localStorage.setItem('share:navCollapsed', String(value));
    setNavCollapsed(value);
  };
  const share = useShare();
  const { initTheme, theme, setTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const path = getSharePath(pathname);
  const { slug, websiteId, boardId, pixelId, linkId, parameters = {}, shareType } = share;
  const shareTheme = getShareTheme(parameters);
  const onToggleTheme = shareTheme
    ? undefined
    : () => setTheme(theme === 'dark' ? 'light' : 'dark');

  useEffect(() => {
    initTheme(shareTheme, 'system');

    return () => {
      initTheme(undefined, 'system');
    };
  }, [shareTheme, initTheme]);

  // Check if the requested path is allowed
  const pageKey = path || '';
  const isAllowed =
    pageKey === '' || (Object.hasOwn(PAGE_COMPONENTS, pageKey) && parameters[pageKey] === true);
  const PageComponent = PAGE_COMPONENTS[pageKey];

  const entityPage =
    shareType === ENTITY_TYPE.board && boardId ? (
      <BoardViewPage key={boardId} boardId={boardId} showActions={false} />
    ) : shareType === ENTITY_TYPE.pixel && pixelId ? (
      <PixelPage pixelId={pixelId} showHeaderActions={false} />
    ) : shareType === ENTITY_TYPE.link && linkId ? (
      <LinkPage linkId={linkId} showHeaderActions={false} />
    ) : null;

  useEffect(() => {
    if (!isAllowed) {
      router.replace(`/share/${slug}`);
    } else if (shareType === ENTITY_TYPE.website) {
      // Start the permitted report chunk alongside WebsiteProvider's property request.
      PageComponent.preload().catch(error => console.error('Unable to load shared report', error));
    }
  }, [isAllowed, slug, router, shareType, PageComponent]);

  if (entityPage) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {entityPage}
        <ShareFooter />
      </div>
    );
  }

  if (!isAllowed) {
    return null;
  }

  return (
    <div className={styles.layout} data-collapsed={navCollapsed}>
      <div className={styles.mobile}>
        <MobileMenuButton>
          {({ close }) => {
            return <ShareNav onItemClick={close} onToggleTheme={onToggleTheme} />;
          }}
        </MobileMenuButton>
      </div>
      <div className={styles.desktop}>
        <ShareNav
          collapsed={navCollapsed}
          onCollapse={handleCollapse}
          onToggleTheme={onToggleTheme}
        />
      </div>
      <PageBody gap>
        <WebsiteProvider websiteId={websiteId}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <WebsiteHeader showActions={false} allowLink={false} />
            <PageComponent key={websiteId} websiteId={websiteId} />
          </div>
        </WebsiteProvider>
      </PageBody>
    </div>
  );
}
