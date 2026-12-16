import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { WebsiteFilterButton } from './WebsiteFilterButton';

const mocks = vi.hoisted(() => ({
  loadForm: vi.fn(),
  push: vi.fn(),
  updateParams: vi.fn(() => '/next'),
}));

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      all: 'All',
      excludeBounce: 'Exclude bounce visits',
      filter: 'Filter',
      more: 'More',
    },
  }),
  useNavigation: () => ({
    pathname: '/teams/team-1/websites/website-1',
    query: { path: 'eq~home', spf0: 'plan:eq:pro' },
    router: { push: mocks.push },
    updateParams: mocks.updateParams,
  }),
  useFilters: () => ({
    currentFilters: [],
    filters: [{ name: 'path', operator: 'eq', value: 'home' }],
    eventPropertyFilters: [],
    getEventPropertyParams: () => ({}),
  }),
  usePropertyValuesQuery: () => ({ data: [] }),
}));

vi.mock('@/components/input/FilterEditForm', () => {
  mocks.loadForm();
  return {
    FilterEditForm: ({
      onChange,
    }: {
      onChange: (value: {
        filters: Array<{ name: string; operator: string; value: string }>;
        eventPropertyFilters: [];
        sessionPropertyFilters: [];
        segment: string;
      }) => void;
    }) => (
      <button
        type="button"
        onClick={() =>
          onChange({
            filters: [{ name: 'browser', operator: 'eq', value: 'Chrome' }],
            eventPropertyFilters: [],
            sessionPropertyFilters: [],
            segment: 'segment-1',
          })
        }
      >
        Apply draft
      </button>
    ),
  };
});

beforeEach(() => {
  mocks.push.mockReset();
  mocks.updateParams.mockClear();
});

test('loads the editor on demand, keeps bounce first and returns focus after Escape', async () => {
  const { user } = render(<WebsiteFilterButton websiteId="website-1" allowBounceFilter />);
  const trigger = screen.getByRole('button', { name: 'Filter' });
  expect(mocks.loadForm).not.toHaveBeenCalled();
  trigger.focus();
  await user.keyboard('{Enter}');

  const checkbox = screen.getByRole('checkbox', { name: 'Exclude bounce visits' });
  const form = await screen.findByRole('button', { name: 'Apply draft' });

  expect(checkbox.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(trigger).toHaveFocus());
  await user.click(trigger);
  expect(await screen.findByRole('button', { name: 'Apply draft' })).toBeVisible();
  expect(mocks.loadForm).toHaveBeenCalledTimes(1);
});

test('clears stale filters and pushes the updated URL', async () => {
  const { user } = render(<WebsiteFilterButton websiteId="website-1" />);

  await user.click(screen.getByRole('button', { name: 'Filter' }));
  await user.click(await screen.findByRole('button', { name: 'Apply draft' }));

  expect(mocks.updateParams).toHaveBeenCalledWith(
    expect.objectContaining({
      path: undefined,
      spf0: undefined,
      segment: 'segment-1',
      excludeBounce: undefined,
    }),
  );
  expect(mocks.push).toHaveBeenCalledWith('/next');
});
