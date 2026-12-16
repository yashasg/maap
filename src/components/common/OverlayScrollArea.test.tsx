import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { OverlayScrollArea } from './OverlayScrollArea';

test('advances by three quarters of the viewport and updates the reached edge', async () => {
  const { user } = render(
    <OverlayScrollArea showScrollIndicators data-test="scroll">
      Reports
    </OverlayScrollArea>,
  );
  const viewport = screen.getByTestId('scroll');
  Object.defineProperties(viewport, { clientHeight: { value: 200 }, scrollHeight: { value: 350 } });
  viewport.scrollBy = vi.fn();
  fireEvent.scroll(viewport);
  const down = screen.getByRole('button', { name: 'Scroll down' });
  expect(down.parentElement).toHaveAttribute('data-visible', 'true');
  await user.click(down);
  expect(viewport.scrollBy).toHaveBeenCalledWith({ top: 150, behavior: 'smooth' });
  viewport.scrollTop = 149.5;
  fireEvent.scroll(viewport);
  expect(down.parentElement).not.toHaveAttribute('data-visible');
  expect(screen.getByRole('button', { name: 'Scroll up' }).parentElement).toHaveAttribute(
    'data-visible',
    'true',
  );
});
