import type { ErrorInfo, ReactNode } from 'react';
import { ErrorBoundary as Boundary } from 'react-error-boundary';
import { useMessages } from '@/components/hooks';

const logError = (error: unknown, info: ErrorInfo) => {
  // eslint-disable-next-line no-console
  console.error(error instanceof Error ? error : new Error(String(error)), info.componentStack);
};

export function ErrorBoundary({ children }: { children: ReactNode }) {
  const { t, messages, labels } = useMessages();

  const fallbackRender = ({ error, resetErrorBoundary }) => {
    return (
      <div
        role="alert"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          position: 'absolute',
          inset: 0,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <h1>{t(messages.error)}</h1>
        <h3>{error.message}</h3>
        <pre style={{ maxWidth: '100%', overflow: 'auto' }}>{error.stack}</pre>
        <button
          type="button"
          style={{ border: '1px solid currentColor', padding: '6px 12px' }}
          onClick={resetErrorBoundary}
        >
          {t(labels.ok)}
        </button>
      </div>
    );
  };

  return (
    <Boundary fallbackRender={fallbackRender} onError={logError}>
      {children}
    </Boundary>
  );
}
