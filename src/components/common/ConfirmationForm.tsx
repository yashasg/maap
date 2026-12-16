import { Button, Spinner, Stack } from '@grafana/ui';
import type { FormEvent, ReactNode } from 'react';
import { useMessages } from '@/components/hooks';

export interface ConfirmationFormProps {
  message?: ReactNode;
  buttonLabel?: ReactNode;
  buttonVariant?: 'primary' | 'quiet' | 'danger';
  isLoading?: boolean;
  error?: string | Error;
  onConfirm?: () => void;
  onClose?: () => void;
}

export function ConfirmationForm({
  message,
  buttonLabel,
  buttonVariant,
  isLoading,
  error,
  onConfirm,
  onClose,
}: ConfirmationFormProps) {
  const { t, labels, getErrorMessage } = useMessages();
  const errorMessage = getErrorMessage(error);
  const variant =
    buttonVariant === 'danger'
      ? 'destructive'
      : buttonVariant === 'quiet'
        ? 'secondary'
        : 'primary';
  const fill = buttonVariant === 'quiet' ? 'text' : 'solid';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isLoading) onConfirm?.();
  };

  return (
    <form onSubmit={handleSubmit}>
      <Stack direction="column" gap={2}>
        {message && <div>{message}</div>}
        {errorMessage && <p role="alert">{errorMessage}</p>}
        <Stack justifyContent="flex-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
            {t(labels.cancel)}
          </Button>
          <Button
            type="submit"
            variant={variant}
            fill={fill}
            disabled={isLoading}
            aria-busy={isLoading}
            data-test="button-confirm"
          >
            {isLoading && <Spinner inline size="sm" />}
            {buttonLabel || t(labels.ok)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
