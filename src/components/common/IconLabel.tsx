import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import styles from './Links.module.css';

interface IconLabelProps extends HTMLAttributes<HTMLSpanElement> {
  icon: ReactNode;
  label?: ReactNode;
  weight?: CSSProperties['fontWeight'];
  padding?: boolean;
  iconProps?: HTMLAttributes<HTMLSpanElement>;
  labelProps?: HTMLAttributes<HTMLSpanElement> & { wrap?: CSSProperties['whiteSpace'] };
}

export function IconLabel({
  icon,
  label,
  weight,
  iconProps,
  labelProps: { wrap, style: labelStyle, ...labelProps } = {},
  padding,
  style,
  children,
  ...props
}: IconLabelProps) {
  return (
    <span
      {...props}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: padding ? '8px 12px' : undefined,
        ...style,
      }}
    >
      {icon && (
        <span className={styles.icon} {...iconProps}>
          {icon}
        </span>
      )}
      {label && (
        <span {...labelProps} style={{ fontWeight: weight, whiteSpace: wrap, ...labelStyle }}>
          {label}
        </span>
      )}
      {children}
    </span>
  );
}
