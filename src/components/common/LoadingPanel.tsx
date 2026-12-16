import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Ellipsis, LoaderCircle } from '@/components/icons';
import styles from './LoadingPanel.module.css';

export interface LoadingPanelProps extends HTMLAttributes<HTMLDivElement> {
  height?: CSSProperties['height'];
  minHeight?: CSSProperties['minHeight'];
  minWidth?: CSSProperties['minWidth'];
  overflowY?: CSSProperties['overflowY'];
  padding?: string | number;
  data?: any;
  error?: unknown;
  isEmpty?: boolean;
  isLoading?: boolean;
  isFetching?: boolean;
  loadingIcon?: 'dots' | 'spinner';
  loadingPlacement?: 'center' | 'absolute' | 'inline';
  renderEmpty?: () => ReactNode;
  loadingContent?: ReactNode;
  children: ReactNode;
}

export function LoadingPanel({
  data,
  error,
  isEmpty,
  isLoading,
  isFetching,
  loadingIcon = 'dots',
  loadingPlacement = 'absolute',
  renderEmpty = () => <Empty />,
  loadingContent,
  children,
  height,
  minHeight,
  minWidth,
  overflowY,
  padding,
  style,
  ...props
}: LoadingPanelProps): ReactNode {
  const empty = isEmpty ?? checkEmpty(data);
  const loading = isLoading || (isFetching && data == null);
  const placement = loading ? loadingPlacement : 'absolute';

  if (error && !loading) {
    return <ErrorMessage />;
  }

  return (
    <div
      {...props}
      style={{
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        width: '100%',
        height,
        minHeight,
        minWidth,
        overflowY,
        padding: padding != null ? `${+padding / 4}rem` : undefined,
        ...style,
      }}
      aria-busy={!!(loading || isFetching)}
    >
      {loading ? loadingContent : empty ? renderEmpty() : children}
      {((loading && !loadingContent) || (!loading && isFetching)) && (
        <div
          role="status"
          aria-label="Loading"
          data-slot="loading"
          className={styles.loading}
          data-placement={placement}
        >
          {loadingIcon === 'spinner' ? (
            <LoaderCircle className={styles.spinner} />
          ) : (
            <Ellipsis className={styles.dots} />
          )}
        </div>
      )}
    </div>
  );
}

function checkEmpty(data: any) {
  if (!data) return false;

  if (Array.isArray(data)) {
    return data.length <= 0;
  }

  if (typeof data === 'object') {
    return Object.keys(data).length <= 0;
  }

  return !!data;
}
