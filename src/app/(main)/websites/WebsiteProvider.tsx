'use client';
import { Loading } from '@umami/react-zen';
import { createContext, type ReactNode } from 'react';
import { useWebsiteQuery } from '@/components/hooks/queries/useWebsiteQuery';
import type { Website } from '@/generated/prisma/client';

export const WebsiteContext = createContext<Website>(null);

export function WebsiteProvider({
  websiteId,
  children,
}: {
  websiteId: string;
  children: ReactNode;
}) {
  const {
    data: website,
    isFetching,
    isLoading,
  } = useWebsiteQuery(websiteId, {
    placeholderData: undefined,
  });

  if (isLoading || (isFetching && website?.id !== websiteId)) {
    return <Loading placement="absolute" />;
  }

  if (!website || website.id !== websiteId) {
    return null;
  }

  return <WebsiteContext.Provider value={website}>{children}</WebsiteContext.Provider>;
}
