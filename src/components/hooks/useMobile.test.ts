import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { useMobile } from './useMobile';

test('switches phone, tablet and desktop layouts at their inclusive viewport boundaries', () => {
  const { result } = renderHook(useMobile);
  try {
    for (const [width, breakpoint, isPhone, isMobile] of [
      [639, 'base', true, true],
      [640, 'sm', true, true],
      [767, 'sm', true, true],
      [768, 'md', false, true],
      [1023, 'md', false, true],
      [1024, 'lg', false, false],
      [1280, 'xl', false, false],
      [1536, '2xl', false, false],
    ] as const) {
      vi.stubGlobal('innerWidth', width);
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });
      expect(result.current).toEqual({ breakpoint, isPhone, isMobile });
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
