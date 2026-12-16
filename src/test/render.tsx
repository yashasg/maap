import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type RenderOptions,
  screen,
  render as testingLibraryRender,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { FlagsContext } from '@/components/hooks/useFlag';
import { ToastProvider } from '@/components/hooks/useToast';
import { type FlagValues, getDefaultFlagValues } from '@/lib/flags';
import enUS from '../../public/intl/messages/en-US.json';
import { setTestUrl } from './navigation';

// jsdom lacks the native modal top layer and its initial focus step.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.querySelector<HTMLElement>(
      'input:not(:disabled), button:not(:disabled), select:not(:disabled)',
    )?.focus();
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
}

type TestRenderOptions = Omit<RenderOptions, 'wrapper'> & {
  /** Feature flag values, merged over the declared defaults. */
  flags?: Partial<FlagValues>;
  locale?: string;
  messages?: Record<string, unknown>;
  queryClient?: QueryClient;
  route?: string;
};

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        staleTime: 1000 * 60,
      },
    },
  });
}

function TestProviders({
  children,
  flags,
  locale = 'en-US',
  messages = enUS,
  queryClient = createTestQueryClient(),
}: {
  children: ReactNode;
  flags?: Partial<FlagValues>;
  locale?: string;
  messages?: Record<string, unknown>;
  queryClient?: QueryClient;
}) {
  return (
    <FlagsContext.Provider value={{ ...getDefaultFlagValues(), ...flags }}>
      <ToastProvider>
        <NextIntlClientProvider locale={locale} messages={messages} onError={() => null}>
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        </NextIntlClientProvider>
        <div id="grafana-portal-container" />
      </ToastProvider>
    </FlagsContext.Provider>
  );
}

export function render(
  ui: ReactElement,
  {
    flags,
    locale = 'en-US',
    messages = enUS,
    queryClient = createTestQueryClient(),
    route = '/',
    ...options
  }: TestRenderOptions = {},
) {
  setTestUrl(route);

  return {
    queryClient,
    user: userEvent.setup(),
    ...testingLibraryRender(ui, {
      wrapper: ({ children }) => (
        <TestProviders flags={flags} locale={locale} messages={messages} queryClient={queryClient}>
          {children}
        </TestProviders>
      ),
      ...options,
    }),
  };
}

export { screen, userEvent, waitFor, within };
