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
        zIndex: 10000,
        display: 'grid',
        fontSize: '0.75rem',
        lineHeight: 1.4,
        maxWidth: 'calc(100vw - 16px)',
        overflowWrap: 'anywhere',
        backgroundColor: 'var(--zen-surface-inverted, rgba(0, 0, 0, 0.85))',
        borderRadius: 'var(--zen-radius-md, 6px)',
        color: 'var(--zen-surface, #ffffff)',
        gap: '0.625rem',
        padding: '0.75rem 0.875rem',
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
