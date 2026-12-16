import { fireEvent, render, screen } from '@testing-library/react';
import { useTheme } from '@umami/react-zen';
import { beforeEach, expect, test, vi } from 'vitest';
import Gallery from './Gallery';

beforeEach(() => {
  // Grafana measures combobox labels on canvas, which jsdom doesn't implement.
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
  vi.mocked(context, { partial: true }).mockReturnValue({
    measureText: () => ({ width: 80 }) as TextMetrics,
  });
});

test('previews a different theme without changing the app theme', () => {
  const initial = useTheme.getState().theme;
  render(<Gallery />);
  const preview = screen.getByRole('radio', { name: initial === 'dark' ? 'Light' : 'Dark' });
  fireEvent.click(preview);
  expect(preview).toBeChecked();
  expect(useTheme.getState().theme).toBe(initial);
});

test('retry keeps the comparison, while clearing an empty result resets the filters', () => {
  render(<Gallery />);
  const compare = screen.getByRole('button', { name: 'Compare' });
  fireEvent.click(compare);
  fireEvent.click(screen.getByRole('radio', { name: 'Error' }));
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(screen.getByRole('status')).toHaveTextContent('previous 7 days');
  fireEvent.click(screen.getByRole('radio', { name: 'Empty' }));
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(compare).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
});
