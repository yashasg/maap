import { Button, Modal } from '@grafana/ui';
import { type ReactNode, useState } from 'react';
import { useMessages } from '@/components/hooks';
import { Menu } from '@/components/icons';
import styles from './DialogButton.module.css';

export interface MobileMenuButtonProps {
  children?: ReactNode | ((props: { close: () => void }) => ReactNode);
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function MobileMenuButton({ children, isOpen, onOpenChange }: MobileMenuButtonProps) {
  const { t, labels } = useMessages();
  const [localOpen, setLocalOpen] = useState(false);
  const open = isOpen ?? localOpen;
  const setOpen = (value: boolean) => {
    if (isOpen === undefined) setLocalOpen(value);
    onOpenChange?.(value);
  };
  const close = () => setOpen(false);
  const label = t(labels.actions);
  return (
    <>
      <Button
        variant="secondary"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Menu size={16} />
      </Button>
      {open && (
        <Modal title={label} className={styles.menu} isOpen onDismiss={close}>
          {typeof children === 'function' ? children({ close }) : children}
        </Modal>
      )}
    </>
  );
}
