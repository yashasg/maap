import { beforeEach, expect, test, vi } from 'vitest';
import { DATE_RANGE_CONFIG, DEFAULT_DATE_RANGE_VALUE, TIME_FORMAT_CONFIG } from '@/lib/constants';
import { setItem } from '@/lib/storage';
import { setTimeFormat, useApp } from '@/store/app';
import { render, screen, userEvent, within } from '@/test/render';
import { PreferenceSettings } from './PreferenceSettings';

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useLoginQuery: () => ({ user: { id: 'user-1', username: 'admin', role: 'admin' } }),
  };
});

beforeEach(() => {
  localStorage.clear();
  setTimeFormat('auto');
});

test('renders all preference sections and resets saved preferences to defaults', async () => {
  setItem(DATE_RANGE_CONFIG, '7day');
  setItem(TIME_FORMAT_CONFIG, '24h');
  setTimeFormat('24h');

  render(<PreferenceSettings />);

  expect(screen.getByText('Default date range')).toBeInTheDocument();
  expect(screen.getByText('Timezone')).toBeInTheDocument();
  expect(screen.getByText('Time format')).toBeInTheDocument();
  expect(screen.getByText('Language')).toBeInTheDocument();
  expect(screen.getByText('Theme')).toBeInTheDocument();
  expect(screen.getByText('Version')).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Language' })).toHaveValue('English (US) (en-US)');
  const format = screen.getByRole('combobox', { name: 'Time format' });
  await userEvent.click(format);
  await userEvent.keyboard('{ArrowUp}{Enter}');
  expect(useApp.getState().timeFormat).toBe('12h');
  expect(JSON.parse(localStorage.getItem(TIME_FORMAT_CONFIG))).toBe('12h');

  const reset = (name: string) =>
    within(screen.getByRole('group', { name })).getByRole('button', { name: 'Reset' });
  await userEvent.click(reset('Default date range'));
  expect(JSON.parse(localStorage.getItem(DATE_RANGE_CONFIG) || '""')).toBe(
    DEFAULT_DATE_RANGE_VALUE,
  );

  await userEvent.click(reset('Time format'));
  expect(useApp.getState().timeFormat).toBe('auto');
});
