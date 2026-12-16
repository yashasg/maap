import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { ToastProvider, useToast } from './useToast';

function Save() {
  const { toast } = useToast();
  return (
    <button type="button" onClick={() => toast('Saved')}>
      Save
    </button>
  );
}

test('announces repeated saves without stealing focus and resets the dismissal timer', () => {
  vi.useFakeTimers();
  try {
    render(
      <ToastProvider>
        <Save />
      </ToastProvider>,
    );
    const button = screen.getByRole('button');
    button.focus();
    fireEvent.click(button);
    act(() => vi.advanceTimersByTime(2000));
    fireEvent.click(button);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    expect(button).toHaveFocus();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryByRole('status')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
