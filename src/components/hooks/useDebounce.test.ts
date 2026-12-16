import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { useDebounce } from './useDebounce';

test('uses the initial search immediately, restarts on edits or delay changes, and cancels on unmount', () => {
  vi.useFakeTimers();
  try {
    const { result, rerender, unmount } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      {
        initialProps: { value: 'first', delay: 250 },
      },
    );
    expect(result.current).toBe('first');
    rerender({ value: 'second', delay: 250 });
    act(() => vi.advanceTimersByTime(100));
    rerender({ value: 'third', delay: 250 });
    rerender({ value: 'third', delay: 300 });
    act(() => vi.advanceTimersByTime(299));
    expect(result.current).toBe('first');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe('third');
    rerender({ value: 'last', delay: 300 });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
