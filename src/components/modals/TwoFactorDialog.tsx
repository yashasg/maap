import { type ReactNode, useId } from 'react';
import styles from './TwoFactorSetupModal.module.css';

function show(dialog: HTMLDialogElement) {
  dialog.showModal();
  return () => dialog.close();
}

// Required setup and unsaved backup codes must not expose a dismiss button.
export function TwoFactorDialog({
  title,
  onCancel,
  children,
}: {
  title: string;
  onCancel?: () => void;
  children: ReactNode;
}) {
  const heading = useId();
  return (
    <dialog
      ref={show}
      aria-labelledby={heading}
      className={styles.twoFactorSetupModal}
      onCancel={event => {
        event.preventDefault();
        onCancel?.();
      }}
    >
      <h2 id={heading}>{title}</h2>
      {children}
    </dialog>
  );
}
