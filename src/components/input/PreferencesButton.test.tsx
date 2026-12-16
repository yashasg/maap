import { PortalContainer } from '@grafana/ui';
import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { PreferencesButton } from './PreferencesButton';

const load = vi.hoisted(() => vi.fn());

vi.mock('@/app/(main)/settings/preferences/TimezoneSetting', () => {
  load('timezone');
  return { TimezoneSetting: () => <input aria-label="Zone" /> };
});
vi.mock('@/app/(main)/settings/preferences/TimeFormatSetting', () => {
  load('time');
  return { TimeFormatSetting: () => <input aria-label="Format" /> };
});
vi.mock('@/app/(main)/settings/preferences/DateRangeSetting', () => {
  load('date');
  return { DateRangeSetting: () => <input aria-label="Dates" /> };
});

test('loads preferences on first open, supports keyboard interaction and restores focus', async () => {
  const { user } = render(
    <>
      <PortalContainer />
      <PreferencesButton />
    </>,
  );
  const trigger = screen.getByRole('button', { name: 'Preferences' });
  expect(load).not.toHaveBeenCalled();
  trigger.focus();
  await user.keyboard('{Enter}');
  const zone = await screen.findByLabelText('Zone');
  expect(load).toHaveBeenCalledTimes(3);
  const close = screen.getByRole('button', { name: 'Close' });
  close.focus();
  await user.tab();
  expect(zone).toHaveFocus();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(screen.queryByLabelText('Zone')).toBeNull();
});
