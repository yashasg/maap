import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { useTheme } from '@/components/hooks/useTheme';
import Gallery from './Gallery';

test('previews a different theme without changing the app theme', () => {
  const { result } = renderHook(useTheme);
  const initial = result.current.theme;
  render(<Gallery />);
  const preview = screen.getByRole('radio', { name: initial === 'dark' ? 'Light' : 'Dark' });
  fireEvent.click(preview);
  expect(preview).toBeChecked();
  expect(result.current.theme).toBe(initial);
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
