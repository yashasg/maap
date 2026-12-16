import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import { render, screen } from '@/test/render';
import { PropertyFilters } from './PropertyFilters';

const mocks = vi.hoisted(() => ({
  fields: [] as Array<{ propertyName: string; dataType: number }>,
}));

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels: { properties: 'Properties' },
    messages: { nothingSelected: 'Nothing selected' },
  }),
  useMobile: () => ({ isMobile: false }),
  usePropertyFieldsQuery: () => ({
    data: mocks.fields,
    isLoading: false,
    isFetching: false,
    error: undefined,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/components/common/LoadingPanel', () => ({
  LoadingPanel: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/common/Empty', () => ({
  Empty: ({ message }: { message: string }) => <div>{message}</div>,
}));
vi.mock('./PropertyFilterRecord', () => ({ PropertyFilterRecord: () => null }));

beforeEach(() => {
  mocks.fields = [];
});

test('adds the dominant property type without losing its identity', async () => {
  mocks.fields = [
    { propertyName: 'plan', dataType: DATA_TYPE.string },
    { propertyName: 'plan', dataType: DATA_TYPE.number },
  ];
  const onChange = vi.fn();
  const { user } = render(
    <PropertyFilters source="event" websiteId="website-1" onChange={onChange} />,
  );

  expect(screen.getAllByRole('button', { name: 'plan' })).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: 'plan' }));

  expect(onChange).toHaveBeenCalledWith([
    {
      propertyName: 'plan',
      dataType: DATA_TYPE.string,
      operator: OPERATORS.equals,
      value: '',
    },
  ]);
});

test('accepts saved filters with a null value', () => {
  render(
    <PropertyFilters source="session" websiteId="website-1" value={null} onChange={vi.fn()} />,
  );

  expect(screen.getByText('Nothing selected')).toBeInTheDocument();
});
