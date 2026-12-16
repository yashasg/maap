import { beforeEach, expect, test, vi } from 'vitest';
import { getTestRouter, resetTestNavigation } from '@/test/navigation';
import { render, screen, waitFor } from '@/test/render';
import { FilterBar } from './FilterBar';

const { loadSegmentForm, mockSegmentEditForm } = vi.hoisted(() => ({
  loadSegmentForm: vi.fn(),
  mockSegmentEditForm: vi.fn(),
}));

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useFilters: () => ({
      filters: [
        {
          name: 'browser',
          type: 'browser',
          label: 'Browser',
          operator: 'eq',
          value: 'Chrome',
        },
      ],
      eventPropertyFilters: [],
      sessionPropertyFilters: [],
      operatorLabels: { eq: 'is' },
      isDashboard: false,
      getEventPropertyParams: () => ({}),
    }),
    useFormat: () => ({ formatValue: (value: string) => value }),
    useWebsiteSegmentQuery: () => ({ data: null, isLoading: false }),
  };
});

vi.mock('@/app/(main)/websites/[websiteId]/segments/SegmentEditForm', () => {
  loadSegmentForm();
  return {
    SegmentEditForm: props => {
      mockSegmentEditForm(props);
      return <button onClick={props.onClose}>Close segment editor</button>;
    },
  };
});

beforeEach(() => {
  resetTestNavigation();
  mockSegmentEditForm.mockClear();
});

test('removes a filter through the URL and passes the active filters to the save dialog', async () => {
  const { user } = render(<FilterBar websiteId="website-1" />, {
    route: '/websites/website-1?browser=Chrome',
  });

  await user.click(screen.getByRole('button', { name: 'Remove Browser is Chrome' }));
  expect(getTestRouter().push).toHaveBeenLastCalledWith('/websites/website-1');

  const trigger = screen.getByRole('button', { name: 'Save segment' });
  expect(loadSegmentForm).not.toHaveBeenCalled();
  await user.click(trigger);
  expect(await screen.findByRole('dialog')).toBeVisible();
  const close = await screen.findByRole('button', { name: 'Close segment editor' });
  expect(mockSegmentEditForm).toHaveBeenLastCalledWith(
    expect.objectContaining({
      websiteId: 'website-1',
      filters: [expect.objectContaining({ name: 'browser', value: 'Chrome' })],
      sessionPropertyFilters: [],
    }),
  );

  await user.click(close);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
});
