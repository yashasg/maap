import { useTheme2 } from '@grafana/ui';
import { type ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function ChartTooltip({
  title,
  color,
  value,
}: {
  title?: string;
  color?: string;
  value?: ReactNode;
}) {
  const theme = useTheme2();
  const { tooltip } = theme.components;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tooltip = ref.current;
    const move = ({ clientX, clientY }: MouseEvent) => {
      const { offsetWidth, offsetHeight } = tooltip;
      const x = Math.max(8, Math.min(clientX - offsetWidth / 2, innerWidth - offsetWidth - 8));
      const y = Math.max(8, clientY - offsetHeight - 10);
      tooltip.style.transform = `translate(${x}px, ${y}px)`;
    };
    document.addEventListener('mousemove', move, { passive: true });
    return () => document.removeEventListener('mousemove', move);
  }, []);

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        transform: 'translate(-100%, -100%)',
        pointerEvents: 'none',
        zIndex: theme.zIndex.tooltip,
        display: 'grid',
        ...theme.typography.bodySmall,
        maxWidth: 'calc(100vw - 16px)',
        overflowWrap: 'anywhere',
        backgroundColor: tooltip.background,
        borderRadius: theme.shape.radius.default,
        boxShadow: theme.shadows.z2,
        color: tooltip.text,
        gap: theme.spacing(1),
        padding: theme.spacing(1, 1.5),
      }}
    >
      {title && <span>{title}</span>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {color && (
          <span
            aria-hidden
            style={{
              width: 8,
              height: 8,
              flexShrink: 0,
              borderRadius: '50%',
              backgroundColor: color,
            }}
          />
        )}
        {value}
      </div>
    </div>,
    document.body,
  );
}
