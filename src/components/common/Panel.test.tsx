import { expect, test } from 'vitest';
import { render, screen } from '@/test/render';
import { Panel } from './Panel';

test('fullscreen keeps panel content mounted and Escape restores sizing and focus', async () => {
  const { user } = render(
    <Panel allowFullscreen height="900px" maxHeight="900px" data-test="panel">
      <input aria-label="Query" defaultValue="Checkout" />
    </Panel>,
  );
  const content = screen.getByRole('textbox');
  const toggle = screen.getByRole('button', { expanded: false });
  await user.click(toggle);
  expect(screen.getByTestId('panel')).toHaveStyle({ position: 'fixed', maxHeight: 'none' });
  await user.keyboard('{Escape}');
  expect(toggle).toHaveFocus();
  expect(screen.getByTestId('panel')).toHaveStyle({ height: '900px', maxHeight: '900px' });
  expect(screen.getByRole('textbox')).toBe(content);
});
