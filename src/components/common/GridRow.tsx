import type { CSSProperties, ReactNode } from 'react';
import styles from './Page.module.css';

export function GridRow(props: {
  layout?: 'one' | 'two' | 'three' | 'one-two' | 'two-one' | 'compare';
  className?: string;
  minHeight?: CSSProperties['minHeight'];
  children?: ReactNode;
}) {
  const { layout = 'two', children, minHeight, className } = props;
  return (
    <div
      className={[styles.grid, className].filter(Boolean).join(' ')}
      data-layout={layout}
      style={{ minHeight }}
    >
      {children}
    </div>
  );
}
