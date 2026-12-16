import type { HTMLAttributes, ReactNode } from 'react';
import { ArrowRight } from '@/components/icons';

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
  const neutral = value === 0 || Number.isNaN(value);
  const good = reverseColors ? !positive : positive;

  return (
    <div
      {...props}
      style={{
        display: 'flex',
        alignItems: 'center',
        alignSelf: 'flex-start',
        fontSize: '1rem',
        lineHeight: '20px',
        borderRadius: 'var(--gf-radius-sm)',
        padding: '4px 8px',
        gap: 8,
        color: 'var(--gf-text-primary)',
        background: neutral
          ? 'var(--gf-background-secondary)'
          : good
            ? 'var(--gf-success-transparent)'
            : 'var(--gf-error-transparent)',
        ...style,
      }}
    >
      {!neutral && (
        <ArrowRight
          color={good ? 'var(--gf-success-text)' : 'var(--gf-error-text)'}
          size={{ xs: 12, sm: 16, md: 20, lg: 24 }[size]}
          style={{ transform: `rotate(${positive ? -90 : 90}deg)` }}
        />
      )}
      {children || value}
    </div>
  );
}
