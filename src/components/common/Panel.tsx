import { Button, useTheme2 } from '@grafana/ui';
import { type CSSProperties, type HTMLAttributes, type ReactNode, useState } from 'react';
import { useMessages } from '@/components/hooks';
import { Maximize, X } from '@/components/icons';
import styles from './Panel.module.css';

export interface PanelProps
  extends HTMLAttributes<HTMLDivElement>,
    Pick<
      CSSProperties,
      | 'width'
      | 'height'
      | 'minWidth'
      | 'minHeight'
      | 'maxHeight'
      | 'overflow'
      | 'position'
      | 'gridColumn'
    > {
  title?: string;
  description?: string;
  allowFullscreen?: boolean;
  toolbar?: ReactNode;
  padding?: '0';
  paddingX?: '0';
  paddingY?: '0';
  paddingBottom?: '0';
}

const fullscreenStyles: CSSProperties = {
  position: 'fixed',
  width: '100vw',
  height: '100dvh',
  maxHeight: 'none',
  minHeight: 0,
  top: 0,
  left: 0,
  border: 'none',
};

export function Panel({
  title,
  description,
  allowFullscreen,
  toolbar,
  style,
  children,
  height,
  width,
  minWidth,
  minHeight,
  maxHeight,
  overflow,
  position,
  gridColumn,
  className,
  padding,
  paddingX,
  paddingY,
  paddingBottom,
  ...props
}: PanelProps) {
  const { t, labels } = useMessages();
  const theme = useTheme2();
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  return (
    <div
      {...props}
      className={[styles.panel, className].filter(Boolean).join(' ')}
      style={{
        height,
        width,
        minHeight,
        minWidth,
        maxHeight,
        overflow,
        position,
        gridColumn,
        paddingInline: paddingX ?? padding,
        paddingBlock: paddingY ?? padding,
        paddingBottom,
        ...style,
        ...(isFullscreen && { ...fullscreenStyles, zIndex: theme.zIndex.activePanel }),
      }}
      onKeyDown={event => {
        props.onKeyDown?.(event);
        if (event.key === 'Escape' && !event.defaultPrevented) setIsFullscreen(false);
      }}
    >
      {title && <h2 style={theme.typography.h4}>{title}</h2>}
      {description && <span style={{ color: 'var(--gf-text-secondary)' }}>{description}</span>}
      {(allowFullscreen || toolbar) && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
          {toolbar}
          {allowFullscreen && (
            <Button
              size="sm"
              variant="secondary"
              fill="text"
              aria-label={t(isFullscreen ? labels.close : labels.maximize)}
              aria-expanded={isFullscreen}
              title={t(isFullscreen ? labels.close : labels.maximize)}
              onClick={handleFullscreen}
            >
              {isFullscreen ? <X size={16} /> : <Maximize size={16} />}
            </Button>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
