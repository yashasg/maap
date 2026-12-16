import { Button, Modal } from '@grafana/ui';
import { useRef, useState } from 'react';
import { useMessages, useModified } from '@/components/hooks';
import { ApiKeyAddForm } from './ApiKeyAddForm';

export function ApiKeyAddButton({ onSave }: { onSave?: () => void }) {
  const { t, labels } = useMessages();
  const { touch } = useModified();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const handleSave = () => {
    touch('api-keys');
    onSave?.();
  };

  return (
    <>
      <Button ref={trigger} icon="plus" onClick={() => setOpen(true)}>
        {t(labels.createApiKey)}
      </Button>
      <Modal title={t(labels.createApiKey)} isOpen={open} onDismiss={close} initialFocus={-1}>
        <ApiKeyAddForm onSave={handleSave} onClose={close} />
      </Modal>
    </>
  );
}
