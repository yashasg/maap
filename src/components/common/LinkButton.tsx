import type { AnchorHTMLAttributes, MouseEventHandler } from 'react';
import Link from '@/components/common/Link';
import { useLocale } from '@/components/hooks';
import styles from './Links.module.css';

export interface LinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  scroll?: boolean;
  variant?: 'primary' | 'quiet' | 'outline' | 'default';
  prefetch?: boolean;
  asAnchor?: boolean;
  disabled?: boolean;
  isDisabled?: boolean;
  onPress?: MouseEventHandler<HTMLAnchorElement>;
}

export function LinkButton({
  href,
  variant = 'default',
  scroll = true,
  target,
  prefetch,
  children,
  asAnchor,
  className,
  disabled,
  isDisabled = disabled,
  onClick,
  onPress,
  ...props
}: LinkButtonProps) {
  const { dir } = useLocale();

  const linkProps = {
    ...props,
    className: [styles.button, className].filter(Boolean).join(' '),
    'data-variant': variant,
    'aria-disabled': isDisabled,
    tabIndex: isDisabled ? -1 : props.tabIndex,
    target,
    onClick: event => {
      if (isDisabled) return event.preventDefault();
      onClick?.(event);
      if (!event.defaultPrevented) onPress?.(event);
    },
  } satisfies AnchorHTMLAttributes<HTMLAnchorElement> & { 'data-variant': string };

  return asAnchor ? (
    <a {...linkProps} href={href}>
      {children}
    </a>
  ) : (
    <Link {...linkProps} href={href} dir={dir} scroll={scroll} prefetch={prefetch}>
      {children}
    </Link>
  );
}
