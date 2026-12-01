import { renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { expect, test } from 'vitest';
import enUS from '../../../public/intl/messages/en-US.json';
import { useMessages } from './useMessages';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="en-US" messages={enUS}>
      {children}
    </NextIntlClientProvider>
  );
}

test('translates string API error codes', () => {
  const { result } = renderHook(() => useMessages(), { wrapper });
  const error = Object.assign(new Error('Incorrect username or password'), {
    code: 'incorrect-username-password',
  });

  expect(result.current.getErrorMessage(error)).toBe('Incorrect username and/or password.');
});

test('ignores numeric DOMException error codes instead of rendering message.12', () => {
  const { result } = renderHook(() => useMessages(), { wrapper });
  const error = Object.assign(new Error('The string did not match the expected pattern.'), {
    code: 12,
  });

  expect(result.current.getErrorMessage(error)).toBe(
    'The string did not match the expected pattern.',
  );
});

test('falls back to the generic translated error when message is empty', () => {
  const { result } = renderHook(() => useMessages(), { wrapper });
  const error = Object.assign(new Error(''), { status: 500 });

  expect(result.current.getErrorMessage(error)).toBe('Something went wrong.');
});
