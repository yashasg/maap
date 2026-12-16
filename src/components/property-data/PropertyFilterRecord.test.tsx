import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import type { PropertyFilter } from '@/lib/types';
import { render, screen, waitFor, within } from '@/test/render';
import { PropertyFilterRecord } from './PropertyFilterRecord';

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  usePropertyValuesQuery: () => ({ data: [], isLoading: false }),
}));

function renderRecord(filter: PropertyFilter, onChange = vi.fn(), onRemove = vi.fn()) {
  return {
    onChange,
    onRemove,
    ...render(
      <PropertyFilterRecord
        source="event"
        websiteId="website-1"
        filter={filter}
        filters={[filter]}
        onChange={onChange}
        onRemove={onRemove}
      />,
    ),
  };
}

test('preserves the property type ID and resets values when operator modes change', async () => {
  const filter: PropertyFilter = {
    propertyName: 'plan',
    dataType: DATA_TYPE.string,
    operator: OPERATORS.equals,
    value: 'pro,team',
  };
  const { onChange, user } = renderRecord(filter);

  await user.click(screen.getByRole('combobox', { name: 'plan operator' }));
  await user.click(screen.getByRole('option', { name: 'Contains' }));

  expect(onChange).toHaveBeenCalledWith({
    ...filter,
    operator: OPERATORS.contains,
    value: '',
  });
});

test('keeps array values on the ComboBox free-text contract', () => {
  const filter: PropertyFilter = {
    propertyName: 'tags',
    dataType: DATA_TYPE.array,
    operator: OPERATORS.contains,
    value: '',
  };
  const { onChange } = renderRecord(filter);

  fireEvent.change(screen.getByRole('combobox', { name: 'tags' }), {
    target: { value: 'beta' },
  });

  expect(onChange).toHaveBeenLastCalledWith({ ...filter, value: 'beta' });
});

test('edits a date through a local native input and applies the exact date ID', async () => {
  const filter: PropertyFilter = {
    propertyName: 'createdAt',
    dataType: DATA_TYPE.date,
    operator: OPERATORS.before,
    value: '2026-03-08',
  };
  const { onChange, user } = renderRecord(filter);

  await user.click(screen.getByRole('button', { name: 'createdAt date' }));
  const dialog = await screen.findByRole('dialog');
  const input = within(dialog).getByLabelText('Date');
  expect(input).toHaveValue('2026-03-08');

  const apply = within(dialog).getByRole('button', { name: 'Apply' });
  for (const value of ['1999-12-31', '9999-12-31']) {
    fireEvent.change(input, { target: { value } });
    expect(apply).toBeDisabled();
  }
  fireEvent.change(input, { target: { value: '2026-11-02' } });
  await user.click(apply);

  expect(onChange).toHaveBeenCalledWith({ ...filter, value: '2026-11-02' });
});

test('clears only on Apply, while Cancel and Escape preserve the value and restore focus', async () => {
  const filter: PropertyFilter = {
    propertyName: 'createdAt',
    dataType: DATA_TYPE.date,
    operator: OPERATORS.after,
    value: '2026-03-08',
  };
  const { onChange, user } = renderRecord(filter);
  const trigger = screen.getByRole('button', { name: 'createdAt date' });

  await user.click(trigger);
  let dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Clear' }));
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(onChange).not.toHaveBeenCalled();

  await user.click(trigger);
  dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Clear' }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
  expect(onChange).toHaveBeenCalledWith({ ...filter, value: '' });

  await user.click(trigger);
  await screen.findByRole('dialog');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(onChange).toHaveBeenCalledTimes(1);
});

test('removes the record from an accessible button', async () => {
  const filter: PropertyFilter = {
    propertyName: 'score',
    dataType: DATA_TYPE.number,
    operator: OPERATORS.greaterThan,
    value: '10',
  };
  const { onRemove, user } = renderRecord(filter);

  await user.click(screen.getByRole('button', { name: 'Remove score' }));

  expect(onRemove).toHaveBeenCalledTimes(1);
});
