import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ThemeModeSelector } from './ThemeModeSelector';

test('only offers system mode when enabled and leaves selection to the caller', async () => {
  const onChange = vi.fn();
  const { user, rerender } = render(<ThemeModeSelector value="dark" onChange={onChange} />);
  expect(screen.queryByRole('button', { name: 'System' })).toBeNull();
  rerender(<ThemeModeSelector value="dark" includeSystem onChange={onChange} />);
  await user.click(screen.getByRole('button', { name: 'System', pressed: false }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith('system');
  expect(screen.getByRole('button', { pressed: true })).toHaveAccessibleName('Dark');
});
