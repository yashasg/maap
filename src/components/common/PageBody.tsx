'use client';
import type { HTMLAttributes, ReactNode } from 'react';
import { ErrorMessage } from './ErrorMessage';
import { LoadingPanel } from './LoadingPanel';
import styles from './Page.module.css';

const DEFAULT_WIDTH = '1320px';

export function PageBody({
  maxWidth = DEFAULT_WIDTH,
  error,
  isLoading,
  children,
  gap,
  className,
  style,
  ...props
}: {
  maxWidth?: string;
  error?: unknown;
  isLoading?: boolean;
  children?: ReactNode;
  gap?: boolean | string;
} & HTMLAttributes<HTMLDivElement>) {
  if (error) {
    return <ErrorMessage />;
  }

  if (isLoading) {
    return (
      <LoadingPanel
        isLoading
        loadingIcon="spinner"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        {null}
      </LoadingPanel>
    );
  }

  return (
    <div
      {...props}
      className={[styles.body, className].filter(Boolean).join(' ')}
      style={{ maxWidth, gap: gap === true ? 12 : gap ? `${+gap / 4}rem` : undefined, ...style }}
    >
      {children}
    </div>
  );
}
