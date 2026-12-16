'use client';
import { Column, Grid, Row, useTheme } from '@umami/react-zen';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { WebsiteHeader } from '@/app/(main)/websites/[websiteId]/WebsiteHeader';
import { WebsiteProvider } from '@/app/(main)/websites/WebsiteProvider';
import {
  BoardViewPage,
  LinkPage,
  PixelPage,
  sharedReports,
  WebsitePage,
} from '@/app/analyticsPages';
import { GrafanaTheme } from '@/app/GrafanaTheme';
import { PageLoading } from '@/app/PageLoading';
import { PageBody } from '@/components/common/PageBody';
import { useShare } from '@/components/hooks';
import { MobileMenuButton } from '@/components/input/MobileMenuButton';
import { ENTITY_TYPE } from '@/lib/constants';
import { getShareTheme } from '@/lib/share';
import { ShareFooter } from './ShareFooter';
import { ShareNav } from './ShareNav';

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
  return (
    <GrafanaTheme>
      <ShareContent />
    </GrafanaTheme>
  );
}

function ShareContent() {
  const [navCollapsed, setNavCollapsed] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('share:navCollapsed') === 'true',
  );

  const handleCollapse = (value: boolean) => {
    localStorage.setItem('share:navCollapsed', String(value));
    setNavCollapsed(value);
  };
  const share = useShare();
  const { initTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const path = getSharePath(pathname);
  const { slug, websiteId, boardId, pixelId, linkId, parameters = {}, shareType } = share;
  const shareTheme = getShareTheme(parameters);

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
      <BoardViewPage boardId={boardId} showActions={false} />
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
      <Column>
        <Suspense fallback={<PageLoading />}>{entityPage}</Suspense>
        <ShareFooter />
      </Column>
    );
  }

  if (!isAllowed) {
    return null;
  }

  return (
    <Grid columns={{ base: '1fr', lg: `${navCollapsed ? '60px' : '240px'} 1fr` }} width="100%">
      <Row display={{ base: 'flex', lg: 'none' }} alignItems="center" gap padding="3">
        <MobileMenuButton>
          {({ close }) => {
            return <ShareNav onItemClick={close} />;
          }}
        </MobileMenuButton>
      </Row>
      <Column display={{ base: 'none', lg: 'flex' }} marginRight="2">
        <ShareNav collapsed={navCollapsed} onCollapse={handleCollapse} />
      </Column>
      <PageBody gap>
        <WebsiteProvider websiteId={websiteId}>
          <Column>
            <WebsiteHeader showActions={false} allowLink={false} />
            <Suspense fallback={<PageLoading />}>
              <PageComponent websiteId={websiteId} />
            </Suspense>
          </Column>
        </WebsiteProvider>
      </PageBody>
    </Grid>
  );
}
