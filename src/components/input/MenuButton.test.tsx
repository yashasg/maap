import { createRef } from 'react';
import { expect, test, vi } from 'vitest';
import { Edit } from '@/components/icons';
import { render, screen } from '@/test/render';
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
});

test('forwards the trigger ref and prevents disabled actions', async () => {
  const ref = createRef<HTMLButtonElement>();
  const onAction = vi.fn();
  const { user } = render(
    <MenuButton
      ref={ref}
      items={[{ id: 'delete', label: 'Delete', disabled: true }]}
      onAction={onAction}
    />,
  );

  const button = screen.getByRole('button', { name: 'More' });
  expect(ref.current).toBe(button);

  await user.click(button);
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }));

  expect(onAction).not.toHaveBeenCalled();
});
