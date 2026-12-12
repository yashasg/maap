import { useEffect, useEffectEvent } from 'react';

export function useWindowEvent<K extends keyof WindowEventMap>(
  type: K,
  listener: (event: WindowEventMap[K]) => void,
) {
  const onEvent = useEffectEvent(listener);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (event: WindowEventMap[K]) => onEvent(event);
    window.addEventListener(type, handler);
    return () => window.removeEventListener(type, handler);
  }, [type]);
}
