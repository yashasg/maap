import { createRef } from 'react';
import { expect, test, vi } from 'vitest';
import { Edit } from '@/components/icons';
import { render, screen, waitFor } from '@/test/render';
import { MenuButton } from './MenuButton';

test('preserves item actions while still notifying the parent handler', async () => {
  const onItemAction = vi.fn();
  const onMenuAction = vi.fn();
  const { user } = render(
    <MenuButton
      items={[
        {
          id: 'edit',
          label: 'Edit',
          icon: <Edit />,
          onAction: onItemAction,
          'data-test': 'link-button-edit',
        },
      ]}
      onAction={onMenuAction}
    />,
  );

  const button = screen.getByRole('button', { name: 'More' });

  button.focus();
  await user.keyboard('{Enter}');

  const item = screen.getByRole('menuitem', { name: 'Edit' });
  expect(item).toHaveAttribute('data-test', 'link-button-edit');

  await user.click(item);

  expect(onItemAction).toHaveBeenCalledWith('edit');
  expect(onMenuAction).toHaveBeenCalledWith('edit');
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});

test('forwards the ref, skips disabled actions, and returns focus on Escape', async () => {
  const ref = createRef<HTMLButtonElement>();
  const onAction = vi.fn();
  const { user } = render(
    <MenuButton
      ref={ref}
      aria-label="Website actions"
      items={[
        { id: 'edit', label: 'Edit' },
        { id: 'delete', label: 'Delete', disabled: true },
        { id: 'share', label: 'Share' },
      ]}
      onAction={onAction}
    />,
  );

  const button = screen.getByRole('button', { name: 'Website actions' });
  expect(ref.current).toBe(button);

  await user.click(button);
  expect(screen.getByRole('menu', { name: 'Website actions' })).toBeVisible();
  // Floating UI applies the dropdown's initial focus on the next frame.
  await new Promise(requestAnimationFrame);
  expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveFocus();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(button).toHaveFocus());

  await user.click(button);
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }));

  expect(onAction).not.toHaveBeenCalled();
});
