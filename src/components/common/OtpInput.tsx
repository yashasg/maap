'use client';
import { type ClipboardEvent, type KeyboardEvent, useEffect, useRef } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  disabled?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
}

const LENGTH = 6;

const focusInput = (el: HTMLInputElement | null) => el?.focus();

export function OtpInput({
  value,
  onChange,
  onComplete,
  disabled,
  readOnly,
  autoFocus,
}: OtpInputProps) {
  const digits = Array.from({ length: LENGTH }, (_, i) => value?.[i] ?? '');
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  // Disabling the inputs drops focus, so focus the first digit again once they are enabled.
  useEffect(() => {
    if (autoFocus && !disabled) {
      focusInput(refs.current[0]);
    }
  }, [autoFocus, disabled]);

  // Start over at the first digit when the value is cleared, e.g. after a rejected code.
  useEffect(() => {
    if (!value && refs.current.some(el => el?.contains(document.activeElement))) {
      focusInput(refs.current[0]);
    }
  }, [value]);

  const update = (index: number, char: string) => {
    const next = digits.slice();
    next[index] = char;
    const newVal = next.join('');
    onChange(newVal);
    if (newVal.length === LENGTH) {
      onComplete?.(newVal);
    }
  };

  const applyPastedValue = (digitsStr: string) => {
    const pasted = digitsStr.replace(/\D/g, '').slice(0, LENGTH);
    const next = Array.from({ length: LENGTH }, (_, i) => pasted[i] ?? '');
    const newVal = next.join('');
    onChange(newVal);
    if (newVal.length === LENGTH) {
      onComplete?.(newVal);
      focusInput(refs.current[LENGTH - 1]);
    } else {
      focusInput(refs.current[pasted.length]);
    }
  };

  const handleInput = (index: number, raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');

    if (digitsOnly.length > 1) {
      applyPastedValue(digitsOnly);
      return;
    }

    const char = digitsOnly;
    if (!char) return;
    update(index, char);
    if (index < LENGTH - 1) {
      focusInput(refs.current[index + 1]);
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !readOnly) {
      e.preventDefault();
      if (digits[index]) {
        update(index, '');
      } else if (index > 0) {
        update(index - 1, '');
        focusInput(refs.current[index - 1]);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      focusInput(refs.current[index - 1]);
    } else if (e.key === 'ArrowRight' && index < LENGTH - 1) {
      focusInput(refs.current[index + 1]);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (!readOnly) {
      applyPastedValue(e.clipboardData.getData('text'));
    }
  };

  return (
    <div style={{ display: 'flex', gap: 8 }}>
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={el => {
            refs.current[i] = el;
          }}
          value={digit}
          onChange={event => handleInput(i, event.currentTarget.value)}
          onKeyDown={e => handleKeyDown(i, e)}
          onPaste={handlePaste}
          disabled={disabled}
          readOnly={readOnly}
          inputMode="numeric"
          maxLength={1}
          autoComplete="one-time-code"
          aria-label={`Digit ${i + 1}`}
          placeholder="0"
          style={{
            width: 32,
            minWidth: 0,
            height: 36,
            textAlign: 'center',
            border: '1px solid var(--gf-border-strong)',
            borderRadius: 'var(--gf-radius-sm)',
            background: 'var(--gf-background-primary)',
          }}
        />
      ))}
    </div>
  );
}
