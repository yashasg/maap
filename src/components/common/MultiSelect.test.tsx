import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { MultiSelect } from './MultiSelect';

function ControlledMultiSelect({ onChange }: { onChange: (values: string[]) => void }) {
  const [value, setValue] = useState<string[]>([]);

  return (
    <MultiSelect
      value={value}
      onChange={values => {
        setValue(values);
        onChange(values);
      }}
      label="Platform"
      items={['web', 'ios']}
      formatValue={value => (value === 'web' ? 'Web' : 'iOS')}
    />
  );
}

test('keeps the menu open while selecting multiple values', async () => {
  const onChange = vi.fn();
  const { user } = render(<ControlledMultiSelect onChange={onChange} />);

  await user.click(screen.getByRole('combobox'));
  await user.click(screen.getByRole('option', { name: 'Web' }));
  await user.click(screen.getByRole('option', { name: 'iOS' }));

  expect(onChange).toHaveBeenLastCalledWith(['web', 'ios']);
});

test.each(['{Escape}', '{Tab}'])('dismisses the menu with %s', async key => {
  const { user } = render(<ControlledMultiSelect onChange={vi.fn()} />);

  await user.click(screen.getByRole('combobox'));
  expect(screen.getByRole('option', { name: 'Web' })).toBeVisible();

  await user.keyboard(key);

  expect(screen.queryByRole('option', { name: 'Web' })).not.toBeInTheDocument();
});

test('forwards controlled search input', async () => {
  const onSearch = vi.fn();
  const { user } = render(
    <MultiSelect
      label="Platform"
      items={['Web']}
      onChange={vi.fn()}
      searchValue=""
      onSearch={onSearch}
    />,
  );

  await user.type(screen.getByRole('combobox'), 'we');

  expect(onSearch).toHaveBeenCalledWith('w');
  expect(onSearch).toHaveBeenCalledWith('e');
});

test('keeps rendered labels for selected values outside the current result set', () => {
  render(
    <MultiSelect
      value={['us']}
      label="Country"
      items={['ca']}
      formatValue={value => (value === 'us' ? 'United States' : 'Canada')}
      onChange={vi.fn()}
    />,
  );

  expect(screen.getByText('United States')).toBeVisible();
});
