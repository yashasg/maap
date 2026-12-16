import { PortalContainer } from '@grafana/ui';
import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { DialogButton } from './DialogButton';

test('opens by keyboard, runs the trigger once and restores focus after the form closes', async () => {
  const onPress = vi.fn();
  const { user } = render(
    <>
      <PortalContainer />
      <DialogButton label="Edit" title="Edit board" onPress={onPress}>
        {({ close }) => (
          <>
            <input autoFocus aria-label="Name" />
            <button type="button" onClick={close}>
              Save
            </button>
          </>
        )}
      </DialogButton>
    </>,
  );
  const trigger = screen.getByRole('button', { name: 'Edit' });
  trigger.focus();
  await user.keyboard('{Enter}');
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('dialog', { name: 'Edit board' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(trigger).toHaveFocus());
});

test('controlled dismissal requests a close without changing visibility or adding a trigger', async () => {
  const onOpenChange = vi.fn();
  const { user, rerender } = render(
    <DialogButton title="Range" isOpen onOpenChange={onOpenChange}>
      Dates
    </DialogButton>,
  );
  await user.keyboard('{Escape}');
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  expect(screen.getByRole('dialog')).toBeVisible();
  rerender(
    <DialogButton title="Range" isOpen={false}>
      Dates
    </DialogButton>,
  );
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});
