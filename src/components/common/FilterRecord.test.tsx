import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { FilterRecord } from './FilterRecord';

vi.mock('@/components/common/Empty', () => ({ Empty: () => <div>Empty</div> }));
vi.mock('@/components/hooks', () => ({
  useFilters: () => ({ fields: [], operators: [] }),
  useFormat: () => ({ formatValue: (value: string) => value }),
  useWebsiteValuesQuery: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/components/icons', () => ({ X: () => null }));

test('keeps commas in regex filter values', () => {
  const value = '^[a-zA-Z0-9]{21,22}$';

  render(
    <FilterRecord
      type="path"
      startDate={new Date('2026-08-01')}
      endDate={new Date('2026-08-02')}
      name="path"
      operator="re"
      value={value}
    />,
  );

  expect(screen.getByLabelText('Filter value')).toHaveValue(value);
});

test('keeps commas when changing to a search operator', () => {
  const value = '^[a-zA-Z0-9]{21,22}$';
  const props = {
    type: 'path',
    startDate: new Date('2026-08-01'),
    endDate: new Date('2026-08-02'),
    name: 'path',
    value,
  };
  const { rerender } = render(<FilterRecord {...props} operator="eq" />);

  rerender(<FilterRecord {...props} operator="re" />);

  expect(screen.getByLabelText('Filter value')).toHaveValue(value);
});
