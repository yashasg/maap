import {
  type CSSProperties,
  createContext,
  type HTMLAttributes,
  type ReactNode,
  useContext,
} from 'react';
import styles from './MetricsBar.module.css';

const MetricsBarJoinedContext = createContext(false);

/** True inside a joined `MetricsBar`, where the bar draws the border and background, not each card. */
export function useMetricsBarJoined() {
  return useContext(MetricsBarJoinedContext);
}

export interface MetricsBarProps extends HTMLAttributes<HTMLDivElement> {
  columns?: CSSProperties['gridTemplateColumns'];
  /** Group the cards in one bordered container, separated by divider lines. Set false for separate cards. */
  joined?: boolean;
  children?: ReactNode;
}

export function MetricsBar({
  joined = true,
  children,
  columns = 'repeat(auto-fit, minmax(160px, 1fr))',
  className,
  style,
  ...props
}: MetricsBarProps) {
  const grid = (
    <div
      {...props}
      className={[joined && styles.joined, className].filter(Boolean).join(' ')}
      style={{ display: 'grid', gridTemplateColumns: columns, gap: joined ? 0 : 12, ...style }}
    >
      <MetricsBarJoinedContext.Provider value={joined}>{children}</MetricsBarJoinedContext.Provider>
    </div>
  );
  return joined ? (
    <div
      style={{
        border: '1px solid var(--gf-border-weak)',
        borderRadius: 'var(--gf-radius-default)',
        background: 'var(--gf-background-primary)',
        overflow: 'hidden',
      }}
    >
      {grid}
    </div>
  ) : (
    grid
  );
}
