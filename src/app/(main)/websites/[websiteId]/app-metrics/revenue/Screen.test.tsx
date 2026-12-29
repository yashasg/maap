import { useQuery } from '@tanstack/react-query';
import { fireEvent } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { CURRENCY_CONFIG } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';
import { render, screen, waitFor } from '@/test/render';
import { RevenuePage } from '../../(reports)/revenue/RevenuePage';
import RevenueScreen, { getRevenueViewState } from './Screen';

const get = vi.fn();
const zero = { sum: 0, count: 0, unique_count: 0, average: 0, arpu: 0 };
const settingsQuery = {
  data: {
    websiteId: 'website-1',
    canWrite: true,
    overviewLayout: 'website',
    colorScheme: 'vibrant',
    revenueDisplayMode: 'none',
  },
  error: null,
  isLoading: false,
  refetch: vi.fn(),
};
const mutate = vi.fn();
const touch = vi.fn();
const push = vi.fn();

vi.mock('@/components/hooks', async () => ({
  ...(await import('@/components/hooks/queries/useRevenueStatsQuery')),
  ...(await import('@/components/hooks/queries/useRevenueChartQuery')),
  ...(await import('@/components/hooks/useDateRange')),
  ...(await import('@/components/hooks/useMessages')),
  useNavigation: () => ({
    query: {},
    router: { push },
    renderUrl: (path: string) => `${path}?date=30d&timezone=UTC&testMode=true`,
  }),
  useAppSettingsQuery: () => settingsQuery,
  useAppSettingsMutation: () => ({
    mutate,
    touch,
    isPending: false,
    error: null,
  }),
  useTimezone: () => ({ timezone: 'UTC' }),
}));

vi.mock('@/components/hooks/useApi', () => ({ useApi: () => ({ get, useQuery }) }));
vi.mock('@/components/hooks/useDateParameters', () => ({ useDateParameters: () => ({}) }));
vi.mock('@/components/hooks/useFilterParameters', () => ({ useFilterParameters: () => ({}) }));
vi.mock('@/components/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

vi.mock('@/components/hooks/useDateRange', () => ({
  useDateRange: () => ({
    dateRange: {
      startDate: new Date('2026-10-01T00:00:00Z'),
      endDate: new Date('2026-10-31T23:59:59Z'),
      unit: 'day',
    },
  }),
}));

vi.mock('../../WebsiteControls', () => ({ WebsiteControls: () => null }));
vi.mock('../../sessions/SessionModal', () => ({ SessionModal: () => null }));
vi.mock('../../(reports)/revenue/RevenueMetricsTable', () => ({ RevenueMetricsTable: () => null }));
vi.mock('../../(reports)/revenue/RevenueSessionsDataTable', () => ({
  RevenueSessionsDataTable: () => null,
}));
vi.mock('../../(reports)/revenue/RevenueChart', () => ({
  RevenueChart: ({ currency, data }) => <div>{`Chart: ${currency} ${data[0].y}`}</div>,
}));

beforeEach(() => {
  localStorage.clear();
  get
    .mockReset()
    .mockImplementation(async url => (url.endsWith('/stats') ? zero : { chart: [{ y: 0 }] }));
  settingsQuery.data.canWrite = true;
  settingsQuery.data.revenueDisplayMode = 'none';
  settingsQuery.error = null;
  settingsQuery.isLoading = false;
  settingsQuery.refetch.mockReset();
  mutate.mockReset();
  touch.mockReset();
  push.mockReset();
});

test('keeps setup, loading, failure, zero and populated states distinct', () => {
  expect(getRevenueViewState({ enabled: false, isLoading: true })).toBe('loading');
  expect(
    getRevenueViewState({ enabled: false, isLoading: false, error: new Error('failed') }),
  ).toBe('error');
  expect(getRevenueViewState({ enabled: false, isLoading: false, data: { count: 1 } })).toBe(
    'setup',
  );
  expect(getRevenueViewState({ enabled: true, isLoading: false, data: { count: 0 } })).toBe('zero');
  expect(getRevenueViewState({ enabled: true, isLoading: false, data: { count: 1 } })).toBe(
    'report',
  );
});

test('shows the genuine SDK setup path before revenue is configured', () => {
  render(<RevenueScreen websiteId="website-1" />);

  expect(screen.getByText('Set up revenue tracking')).toBeInTheDocument();
  expect(screen.getByText(/TelemetryDeck.signal/)).toBeInTheDocument();
  expect(screen.queryByText(/Chart:/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Enable revenue report' }));
  expect(mutate).toHaveBeenCalledWith(
    {
      overviewLayout: 'website',
      colorScheme: 'vibrant',
      revenueDisplayMode: 'revenuecat',
    },
    expect.objectContaining({ onSuccess: expect.any(Function) }),
  );
  const [, options] = mutate.mock.calls[0];
  options.onSuccess();
  expect(touch).toHaveBeenCalledWith('app-settings:website-1');

  fireEvent.click(screen.getByRole('button', { name: 'Review app SDK setup' }));
  expect(push).toHaveBeenCalledWith(
    '/websites/website-1/app-reports/setup?date=30d&timezone=UTC&testMode=true',
  );
});

test('switches the zero notice, totals and chart together without relabeling pending data', async () => {
  settingsQuery.data.revenueDisplayMode = 'revenuecat';
  const { user, queryClient } = render(<RevenueScreen websiteId="website-1" />);
  expect(await screen.findByText('Chart: USD 0')).toBeInTheDocument();
  expect(screen.getByText('Revenue reporting is enabled')).toBeInTheDocument();
  expect(screen.getByText(/no USD revenue/)).toBeInTheDocument();

  const stats = Promise.withResolvers<typeof zero>();
  const chart = Promise.withResolvers<{ chart: { y: number }[] }>();
  get.mockImplementation((url, { currency }) => {
    expect(currency).toBe('EUR');
    return url.endsWith('/stats') ? stats.promise : chart.promise;
  });
  await user.click(screen.getByRole('combobox', { name: /currency/i }));
  await user.click(await screen.findByRole('option', { name: /EUR.*Euro/i }));
  expect(getItem(CURRENCY_CONFIG)).toBe('EUR');
  expect(screen.getByText(/EUR.*Euro/i)).toBeVisible();
  expect.soft(screen.queryByText(/This is a real zero/)).not.toBeInTheDocument();
  expect.soft(screen.queryByText(/Chart:/)).not.toBeInTheDocument();
  expect.soft(screen.queryAllByText('€0.00')).toHaveLength(0);

  stats.resolve({ ...zero, sum: 25, count: 1 });
  await waitFor(() => expect(queryClient.isFetching()).toBe(1));
  expect.soft(screen.queryByText(/Chart:/)).not.toBeInTheDocument();
  chart.resolve({ chart: [{ y: 25 }] });
  expect(await screen.findByText('Chart: EUR 25')).toBeVisible();
  expect(screen.getByText('€25.00')).toBeVisible();
  expect.soft(screen.queryByText(/This is a real zero/)).not.toBeInTheDocument();

  await user.click(screen.getByRole('combobox', { name: /currency/i }));
  await user.click(await screen.findByRole('option', { name: /USD/ }));
  expect(await screen.findByText(/no USD revenue/)).toBeVisible();
  expect(screen.getByText('Chart: USD 0')).toBeVisible();
});

test('the standalone report waits for matching stats when the chart loads first', async () => {
  setItem(CURRENCY_CONFIG, 'EUR');
  const { user } = render(<RevenuePage websiteId="website-1" />);
  expect(await screen.findByText('Chart: EUR 0')).toBeVisible();

  const stats = Promise.withResolvers<typeof zero>();
  get.mockImplementation(url => (url.endsWith('/stats') ? stats.promise : { chart: [{ y: 7 }] }));
  await user.click(screen.getByRole('combobox', { name: /currency/i }));
  await user.click(await screen.findByRole('option', { name: /USD/ }));
  expect(screen.queryByText(/Chart:/)).not.toBeInTheDocument();
  expect(screen.queryAllByText('$0.00')).toHaveLength(0);

  stats.resolve({ ...zero, sum: 7, count: 1 });
  expect(await screen.findByText('Chart: USD 7')).toBeVisible();
  expect(screen.getByText('$7.00')).toBeVisible();
});

test('does not present a failed request as zero revenue', async () => {
  settingsQuery.data.revenueDisplayMode = 'revenuecat';
  get.mockRejectedValueOnce(new Error('unavailable'));

  render(<RevenueScreen websiteId="website-1" />);

  expect(await screen.findByText('Revenue could not be loaded')).toBeInTheDocument();
  expect(screen.queryByText(/This is a real zero/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(settingsQuery.refetch).toHaveBeenCalledOnce();
  expect(await screen.findByText(/no USD revenue/)).toBeInTheDocument();
});

test('respects app-settings write permission', () => {
  settingsQuery.data.canWrite = false;

  render(<RevenueScreen websiteId="website-1" />);

  expect(screen.getByRole('button', { name: 'Enable revenue report' })).toBeDisabled();
  expect(screen.getByText(/do not have permission/)).toBeInTheDocument();
});
