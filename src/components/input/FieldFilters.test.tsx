import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FieldFilters } from './FieldFilters';

const mocks = vi.hoisted(() => ({
  fields: [] as Array<{
    name: string;
    group: string;
    filterLabel: string;
  }>,
  groupLabels: [] as Array<{ key: string; label: string }>,
}));

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels: new Proxy({}, { get: (_, key) => String(key) }),
    messages: new Proxy({}, { get: (_, key) => String(key) }),
  }),
  useFields: () => ({ fields: mocks.fields, groupLabels: mocks.groupLabels }),
  useMobile: () => ({ isMobile: false }),
}));

vi.mock('@/components/common/Empty', () => ({
  Empty: ({ message }: { message: string }) => <div>{message}</div>,
}));

beforeEach(() => {
  mocks.fields = [];
  mocks.groupLabels = [];
});

// Segments saved through the API, or by older versions, can have no `filters` array, and the
// segment edit form passes that straight through. This used to throw "reading 'map'".
test('renders the empty state when a saved segment has no filters', () => {
  render(<FieldFilters websiteId="website-1" />);

  expect(screen.getByText('nothingSelected')).toBeInTheDocument();
});

test('preserves field identity and excludes restricted fields', async () => {
  mocks.fields = [
    { name: 'path', group: 'visit', filterLabel: 'Path' },
    { name: 'event', group: 'visit', filterLabel: 'Event' },
  ];
  mocks.groupLabels = [{ key: 'visit', label: 'Visit' }];
  const onChange = vi.fn();
  const { user } = render(<FieldFilters exclude={['event']} onChange={onChange} />);

  expect(screen.queryByRole('button', { name: 'Event' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Path' }));

  expect(onChange).toHaveBeenCalledWith([{ name: 'path', operator: 'eq', value: '' }]);
});
