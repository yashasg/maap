'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { type ReactNode, useEffect, useLayoutEffect } from 'react';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { type Config, ConfigContext } from '@/components/hooks/useConfig';
import { FlagsContext, type FlagValues } from '@/components/hooks/useFlag';
import { useLocaleMessages } from '@/components/hooks/useLocale';
import { useTheme } from '@/components/hooks/useTheme';
import { ToastProvider } from '@/components/hooks/useToast';
import { GrafanaTheme } from './GrafanaTheme';
import { PageLoading } from './PageLoading';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60,
    },
  },
});

function MessagesProvider({ children }) {
  const { locale, messages, dir, ready, failed, load } = useLocaleMessages();

  useEffect(() => {
    document.documentElement.setAttribute('dir', dir);
    document.documentElement.setAttribute('lang', locale);
  }, [locale, dir]);

  const error = failed && (
    <div role="alert">
      Could not load {failed}.{' '}
      <button type="button" onClick={() => load(failed)}>
        Try again
      </button>
      <button type="button" onClick={() => load('en-US')}>
        Use English
      </button>
    </div>
  );
  if (!ready) return error || <PageLoading />;

  return (
    <NextIntlClientProvider locale={locale} messages={messages[locale]} onError={() => null}>
      {error}
      {children}
    </NextIntlClientProvider>
  );
}

export function Providers({
  config,
  flags,
  children,
}: {
  config: Config;
  flags: FlagValues;
  children: ReactNode;
}) {
  const { initTheme } = useTheme();
  useLayoutEffect(() => {
    initTheme();
  }, [initTheme]);

  return (
    <ConfigContext.Provider value={config}>
      <FlagsContext.Provider value={flags}>
        <GrafanaTheme>
          <MessagesProvider>
            <QueryClientProvider client={client}>
              <ToastProvider>
                <ErrorBoundary>{children}</ErrorBoundary>
              </ToastProvider>
            </QueryClientProvider>
          </MessagesProvider>
        </GrafanaTheme>
      </FlagsContext.Provider>
    </ConfigContext.Provider>
  );
}
