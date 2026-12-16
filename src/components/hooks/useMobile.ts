import { useSyncExternalStore } from 'react';

function subscribe(notify: () => void) {
  window.addEventListener('resize', notify);
  return () => window.removeEventListener('resize', notify);
}

function getBreakpoint() {
  const width = window.innerWidth;
  if (width >= 1536) return '2xl';
  if (width >= 1280) return 'xl';
  if (width >= 1024) return 'lg';
  if (width >= 768) return 'md';
  if (width >= 640) return 'sm';
  return 'base';
}

export function useMobile() {
  const breakpoint = useSyncExternalStore(subscribe, getBreakpoint, () => null);
  const isMobile = ['base', 'sm', 'md'].includes(breakpoint);
  const isPhone = ['base', 'sm'].includes(breakpoint);

  return { breakpoint, isMobile, isPhone };
}
