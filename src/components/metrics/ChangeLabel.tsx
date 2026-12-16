import type { HTMLAttributes, ReactNode } from 'react';
import { ArrowRight } from '@/components/icons';

const STYLES = {
  positive: {
    color: `var(--zen-status-success)`,
    background: `var(--zen-status-success-bg)`,
  },
  negative: {
    color: `var(--zen-status-error)`,
    background: `var(--zen-status-error-bg)`,
  },
  neutral: {
    color: `var(--zen-fg-muted)`,
    background: `var(--zen-surface-raised)`,
  },
};

export function ChangeLabel({
  value,
  size = 'sm',
  reverseColors,
  children,
  showPercentage,
  style,
  ...props
}: {
  value: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  title?: string;
  reverseColors?: boolean;
  showPercentage?: boolean;
  children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  const positive = value >= 0;
  const negative = value < 0;
  const neutral = value === 0 || Number.isNaN(value);
  const good = reverseColors ? negative : positive;

  const colors =
    STYLES[good && 'positive'] || STYLES[!good && 'negative'] || STYLES[neutral && 'neutral'];

  return (
    <div
      {...props}
      style={{
        display: 'flex',
        alignItems: 'center',
        alignSelf: 'flex-start',
        fontSize: '0.875rem',
        lineHeight: '1.25rem',
        padding: '4px 8px',
        gap: 8,
        ...colors,
        ...style,
      }}
    >
      {!neutral && (
        <ArrowRight
          size={{ xs: 12, sm: 16, md: 20, lg: 24 }[size]}
          style={{ transform: `rotate(${positive ? -90 : 90}deg)` }}
        />
      )}
      {children || value}
    </div>
  );
}
