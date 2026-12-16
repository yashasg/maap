import { Button, Field, Input, Spinner, Stack } from '@grafana/ui';
import { type FormEvent, useRef, useState } from 'react';
import { useMessages } from '@/components/hooks';

export function TypeConfirmationForm({
  confirmationValue,
  buttonLabel,
  buttonVariant,
  isLoading,
  error,
  onConfirm,
  onClose,
}: {
  confirmationValue: string;
  buttonLabel?: string;
  buttonVariant?: 'primary' | 'outline' | 'quiet' | 'danger' | 'zero';
  isLoading?: boolean;
  error?: string | Error;
  onConfirm?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const [value, setValue] = useState('');
  const [isInvalid, setIsInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (!confirmationValue) {
    return null;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isLoading) return;
    if (value !== confirmationValue) {
      setIsInvalid(true);
      inputRef.current?.focus();
      return;
    }
    onConfirm?.();
  };

  const variant =
    buttonVariant === 'danger'
      ? 'destructive'
      : buttonVariant === 'primary' || buttonVariant === undefined
        ? 'primary'
        : 'secondary';
  const fill =
    buttonVariant === 'outline'
      ? 'outline'
      : buttonVariant === 'quiet' || buttonVariant === 'zero'
        ? 'text'
        : 'solid';
  const errorMessage = getErrorMessage(error);

  return (
    <form onSubmit={handleSubmit}>
      <Stack direction="column" gap={2}>
        <p>
          {t(messages.actionConfirmation, {
            confirmation: confirmationValue,
          })}
        </p>
        <Field
          label={t(labels.confirm)}
          htmlFor="confirm"
          invalid={isInvalid}
          error={isInvalid ? t(messages.invalidValue) : undefined}
          required
        >
          <Input
            ref={inputRef}
            id="confirm"
            name="confirm"
            autoComplete="off"
            value={value}
            required
            aria-invalid={isInvalid}
            onChange={event => {
              setValue(event.currentTarget.value);
              setIsInvalid(false);
            }}
          />
        </Field>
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
          >
            {isLoading && <Spinner inline size="sm" />}
            {buttonLabel || t(labels.ok)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
