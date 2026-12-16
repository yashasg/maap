import { Button, Modal } from '@grafana/ui';
import {
  type ButtonHTMLAttributes,
  type ComponentProps,
  type MouseEventHandler,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { useMessages } from '@/components/hooks/useMessages';
import styles from './DialogButton.module.css';

export interface DialogButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'title'> {
  variant?: 'primary' | 'outline' | 'quiet' | 'secondary';
  onPress?: MouseEventHandler<HTMLButtonElement>;
  icon?: ReactNode;
  label?: ReactNode;
  title?: ReactNode;
  width?: string;
  height?: string;
  minWidth?: string;
  minHeight?: string;
  dialogClassName?: string;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  children?: ReactNode | ((props: { close: () => void }) => ReactNode);
}

export function DialogButton({
  icon,
  label,
  title = label,
  width,
  height,
  minWidth,
  minHeight,
  dialogClassName,
  isOpen,
  onOpenChange,
  onPress,
  onClick,
  variant,
  children,
  ...props
}: DialogButtonProps) {
  const [open, setOpen] = useState(false);
  const { t, labels } = useMessages();
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) return;
    // An auto-focused form can take focus before the modal records its opener.
    trigger.current?.focus({ preventScroll: true });
    trigger.current = null;
  }, [open]);
  const changeOpen = (next: boolean) => {
    if (isOpen === undefined) setOpen(next);
    onOpenChange?.(next);
  };
  const close = () => changeOpen(false);
  const name =
    props['aria-label'] ||
    (typeof label === 'string' && label) ||
    (typeof title === 'string' && title) ||
    t(labels.details);
  const heading: ComponentProps<typeof Modal> =
    typeof title === 'string' ? { title } : { title: <div>{title}</div>, ariaLabel: name };

  return (
    <>
      {isOpen === undefined && (
        <Button
          {...props}
          aria-label={name}
          aria-haspopup="dialog"
          aria-expanded={open}
          variant={variant === 'primary' ? 'primary' : 'secondary'}
          fill={variant === 'quiet' ? 'text' : variant === 'outline' ? 'outline' : 'solid'}
          onClick={event => {
            onClick?.(event);
            if (!event.defaultPrevented) onPress?.(event);
            if (!event.defaultPrevented) {
              trigger.current = event.currentTarget;
              changeOpen(true);
            }
          }}
        >
          <IconLabel icon={icon} label={label} />
        </Button>
      )}
      {(isOpen ?? open) && (
        <Modal
          {...heading}
          isOpen
          onDismiss={close}
          className={styles.modal}
          contentClassName={dialogClassName}
        >
          <div className={styles.body} style={{ width, height, minWidth, minHeight }}>
            {typeof children === 'function' ? children({ close }) : children}
          </div>
        </Modal>
      )}
    </>
  );
}
