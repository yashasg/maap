import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { EntitySelect } from './EntitySelect';

const options = [
  { id: 'alpha', name: 'Alpha' },
  { id: 'beta', name: 'Beta' },
];

test('preserves selected display and form registration props', async () => {
  const onBlur = vi.fn();
  const ref = vi.fn();
  const { container, user } = render(
    <EntitySelect
      id="entity-picker"
      name="entityId"
      selectedId="beta"
      selectedName="Beta"
      options={options}
      emptyMessage="No results"
      aria-describedby="entity-help"
      aria-invalid
      onBlur={onBlur}
      ref={ref}
    />,
  );

  const input = screen.getByRole('combobox');
  const group = screen.getByRole('group');
  expect(input).toHaveAttribute('id', 'entity-picker');
  expect(group).toHaveAttribute('aria-describedby', 'entity-help');
  expect(group).toContainElement(input);
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('Beta')).toBeVisible();
  expect(container.querySelector('input[name="entityId"]')).toHaveValue('beta');
  expect(ref).toHaveBeenCalled();

  await user.click(input);
  await user.tab();
  expect(onBlur).toHaveBeenCalled();
});

test('searches, returns IDs, and clears remote search when the menu closes', async () => {
  const onChange = vi.fn();
  const onSearch = vi.fn();
  const { user } = render(
    <EntitySelect
      options={options}
      emptyMessage="No results"
      onChange={onChange}
      onSearch={onSearch}
    />,
  );

  const input = screen.getByRole('combobox');
  await user.click(input);
  await user.type(input, 'bet');
  expect(onSearch).toHaveBeenLastCalledWith('bet');

  await user.click(await screen.findByRole('option', { name: 'Beta' }));
  expect(onChange).toHaveBeenCalledWith('beta');
  expect(onSearch).toHaveBeenLastCalledWith('');
});

test('keeps a selected name across searches and clears it on navigation back to the list', async () => {
  const { user, rerender } = render(<EntitySelect options={options} emptyMessage="Empty" />);
  await user.click(screen.getByRole('combobox'));
  await user.click(screen.getByRole('option', { name: 'Beta' }));
  rerender(<EntitySelect options={[]} selectedId="beta" emptyMessage="Empty" />);
  expect(screen.getByText('Beta')).toBeVisible();
  rerender(<EntitySelect options={[]} emptyMessage="Empty" />);
  expect(screen.queryByText('Beta')).toBeNull();
});

test('shows stock loading and empty states', async () => {
  const { rerender, user } = render(
    <EntitySelect options={[]} emptyMessage="No matching entities" isLoading />,
  );

  await user.click(screen.getByRole('combobox'));
  expect(await screen.findByText('Loading...')).toBeVisible();

  rerender(<EntitySelect options={[]} emptyMessage="No matching entities" />);
  expect(await screen.findByText('No matching entities')).toBeVisible();
});
