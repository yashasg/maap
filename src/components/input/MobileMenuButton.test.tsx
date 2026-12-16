import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { MobileMenuButton } from './MobileMenuButton';

test('opens from the keyboard, traps focus, and restores trigger focus when closed', async () => {
  const onOpenChange = vi.fn();
  const { user } = render(
    <MobileMenuButton onOpenChange={onOpenChange}>
      <button type="button">Navigation item</button>
    </MobileMenuButton>,
  );

  const trigger = screen.getByRole('button', { name: 'Actions' });
  trigger.focus();
  await user.keyboard('{Enter}');

  expect(onOpenChange).toHaveBeenCalledWith(true);
  expect(screen.getByRole('dialog', { name: 'Actions' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus());

  await user.keyboard('{Escape}');

  expect(onOpenChange).toHaveBeenLastCalledWith(false);
  expect(screen.queryByRole('dialog', { name: 'Actions' })).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

test('provides a close action to render-prop children', async () => {
  const { user } = render(
    <MobileMenuButton>
      {({ close }) => (
        <button type="button" onClick={close}>
          Select destination
        </button>
      )}
    </MobileMenuButton>,
  );

  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('button', { name: 'Select destination' }));

  expect(screen.queryByRole('dialog', { name: 'Actions' })).not.toBeInTheDocument();
});
