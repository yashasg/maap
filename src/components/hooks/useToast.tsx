'use client';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

const ToastContext = createContext<(message: string) => void>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ message: string }>();
  const toast = useCallback((message: string) => setNotice({ message }), []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div aria-live="polite" aria-atomic="true">
        {notice && (
          <div
            role="status"
            style={{
              position: 'fixed',
              zIndex: 10000,
              insetInlineEnd: 16,
              bottom: 16,
              maxWidth: 'calc(100vw - 32px)',
              overflowWrap: 'anywhere',
              background: 'var(--gf-background-elevated)',
              color: 'var(--gf-text-primary)',
              border: '1px solid var(--gf-border-weak)',
              borderRadius: 'var(--gf-radius-default)',
              padding: '8px 16px',
              pointerEvents: 'none',
            }}
          >
            {notice.message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error('useToast requires a ToastProvider');
  return { toast };
}
