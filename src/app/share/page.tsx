'use client';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import NotFound from '@/app/not-found';
import { PageLoading } from '@/app/PageLoading';
import { SharePage } from './[slug]/[[...path]]/SharePage';
import { ShareProvider } from './ShareProvider';

// Rust serves share.html for every slug. Next already subscribes to pathname changes.
const subscribe = () => () => {};

export default function StandaloneSharePage() {
  const pathname = usePathname();
  const path = useSyncExternalStore(
    subscribe,
    () => pathname,
    () => null,
  );
  if (!path) return <PageLoading />;
  const slug = path.split('/')[2];
  if (!slug) return <NotFound />;
  return (
    <ShareProvider slug={slug}>
      <SharePage />
    </ShareProvider>
  );
}
