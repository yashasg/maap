import { Banner, Button, Field, Input, Modal, Stack } from '@grafana/ui';
import { useState } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { useMessages, useUpdateQuery } from '@/components/hooks';

export function ApiKeyAddForm({ onSave, onClose }: { onSave: () => void; onClose: () => void }) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutate, error, isPending } = useUpdateQuery('/me/api-keys');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  if (createdKey) {
    return (
      <Stack direction="column" gap={2}>
        <Banner variant="warning" title={t(messages.apiKeyCreated)} />
        <Stack alignItems="center">
          <Input aria-label={t(labels.apiKey)} value={createdKey} readOnly />
          <CopyButton value={createdKey} label={t(labels.copy)} />
        </Stack>
        <Modal.ButtonRow>
          <Button onClick={onClose}>{t(labels.close)}</Button>
        </Modal.ButtonRow>
      </Stack>
    );
  }
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        mutate(
          { name: new FormData(event.currentTarget).get('name') },
          {
            onSuccess: result => {
              setCreatedKey(result.key);
              onSave();
            },
          },
        );
      }}
    >
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.name)}>
        <Input name="name" autoComplete="off" autoFocus />
      </Field>
      <Modal.ButtonRow>
        <Button variant="secondary" disabled={isPending} onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {t(labels.save)}
        </Button>
      </Modal.ButtonRow>
    </form>
  );
}
