import { render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { RecordsTable } from './RecordsTable';

test('renders the same record once in either mode and preserves accessible actions', () => {
  const action = vi.fn((row: { name: string }) => <button type="button">Edit {row.name}</button>);
  const props = {
    data: [{ id: 'a', name: 'Alpha' }],
    columns: [
      { id: 'name', label: 'Name', render: (row: { name: string }) => row.name },
      { id: 'actions', render: action },
    ],
  };
  const { rerender } = render(<RecordsTable {...props} aria-label="Sites" />);
  const table = screen.getByRole('table', { name: 'Sites' });
  expect(within(table).getByRole('columnheader', { name: 'Name' })).toBeVisible();
  expect(within(table).getAllByRole('row')).toHaveLength(2);
  expect(action).toHaveBeenCalledExactlyOnceWith(props.data[0], 0);
  action.mockClear();
  rerender(<RecordsTable {...props} displayMode="cards" aria-label="Sites" />);
  expect(screen.queryByRole('table')).toBeNull();
  const cards = screen.getByRole('list', { name: 'Sites' });
  expect(within(cards).getByText('Name')).toBeVisible();
  expect(within(cards).getByRole('button', { name: 'Edit Alpha' })).toBeVisible();
  expect(action).toHaveBeenCalledExactlyOnceWith(props.data[0], 0);
});
