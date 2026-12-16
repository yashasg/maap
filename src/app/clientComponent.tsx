import { type ComponentType, type ReactNode, useSyncExternalStore } from 'react';
import { PageLoading } from './PageLoading';

// App Router's next/dynamic also uses Suspense, which throttles successive reveals.
export function clientComponent<P extends object>(
  load: () => Promise<ComponentType<P>>,
  fallback: ReactNode = <PageLoading />,
) {
  let request: Promise<void>;
  let result: { Component: ComponentType<P> } | { error: unknown } | null = null;
  const snapshot = () => result;
  const preload = () =>
    (request ??= load().then(
      Component => {
        result = { Component };
      },
      error => {
        result = { error };
        throw error;
      },
    ));

  function subscribe(notify: () => void) {
    let active = true;
    const update = () => {
      if (active) notify();
    };
    if (!result) preload().then(update, update);
    return () => {
      active = false;
    };
  }

  function ClientComponent(props: P) {
    const current = useSyncExternalStore(subscribe, snapshot, () => null);
    if (!current) return fallback;
    if ('error' in current) throw current.error;
    return <current.Component {...props} />;
  }

  return Object.assign(ClientComponent, { preload });
}
