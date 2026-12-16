import { render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { RecordsTable } from './RecordsTable';

test('renders the same record once in either mode and preserves accessible actions', () => {
  const action = vi.fn((row: { name: string }) => <button type="button">Edit {row.name}</button>);
  const props = {
    className: 'sites',
    style: { width: '90%' },
    data: [{ id: 'a', name: 'Alpha' }],
    columns: [
      {
        id: 'name',
        label: 'Name',
        width: 'minmax(120px, 2fr)',
        render: (row: { name: string }) => row.name,
      },
      { id: 'actions', width: '80px', render: action },
    ],
  };
  const { rerender } = render(<RecordsTable {...props} aria-label="Sites" />);
  const table = screen.getByRole('table', { name: 'Sites' });
  expect(table).toHaveClass('sites');
  expect(table).toHaveStyle({ width: '90%', gridTemplateColumns: 'minmax(120px, 2fr) 80px' });
  expect(within(table).getByRole('columnheader', { name: 'Name' })).toBeVisible();
  expect(within(table).getAllByRole('row')).toHaveLength(2);
  expect(action).toHaveBeenCalledExactlyOnceWith(props.data[0], 0);
  action.mockClear();
  rerender(<RecordsTable {...props} displayMode="cards" aria-label="Sites" />);
  expect(screen.queryByRole('table')).toBeNull();
  const cards = screen.getByRole('list', { name: 'Sites' });
  expect(cards).toHaveClass('sites');
  expect(cards).toHaveStyle({ width: '90%' });
  expect(within(cards).getByText('Name')).toBeVisible();
  expect(within(cards).getByRole('button', { name: 'Edit Alpha' })).toBeVisible();
  expect(action).toHaveBeenCalledExactlyOnceWith(props.data[0], 0);
});
