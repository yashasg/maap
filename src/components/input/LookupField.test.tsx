import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { LookupField } from './LookupField';

const queryMock = vi.fn();

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    messages: { noResultsFound: 'No results found' },
  }),
  useWebsiteValuesQuery: (params: unknown) => {
    queryMock(params);
    return {
      data: [{ value: '/home' }, { value: '/pricing' }],
      isLoading: false,
    };
  },
}));

function TestLookupField({
  initialValue = '',
  allowCustomValue = true,
  onValueChange,
}: {
  initialValue?: string;
  allowCustomValue?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);

  return (
    <LookupField
      websiteId="website-1"
      type="path"
      value={value}
      allowCustomValue={allowCustomValue}
      onChange={setValue}
      onValueChange={onValueChange}
    />
  );
}

beforeEach(() => {
  queryMock.mockClear();
});

test('offers a manually entered funnel value as a selectable option', () => {
  render(<TestLookupField />);

  fireEvent.change(screen.getByLabelText('LookupField'), { target: { value: '/blog/*' } });

  expect(screen.getByText('/blog/*')).toBeInTheDocument();
});

test('controls ComboBox value and retains wildcard paths when allowCustomValue is true', () => {
  render(<TestLookupField />);

  const input = screen.getByLabelText('LookupField');
  fireEvent.change(input, { target: { value: '*/page/detail/*' } });

  expect(input).toHaveValue('*/page/detail/*');
  expect(screen.getByRole('option', { name: '*/page/detail/*' })).toBeInTheDocument();
});

test('retains custom wildcard path after blur when allowCustomValue is true', () => {
  render(<TestLookupField />);

  const input = screen.getByLabelText('LookupField');
  fireEvent.change(input, { target: { value: '*/page/detail/*' } });
  fireEvent.blur(input);

  expect(screen.getByText('*/page/detail/*')).toBeVisible();
  fireEvent.focus(input);
  expect(input).toHaveValue('*/page/detail/*');
});

test('updates value, search query, and triggers onValueChange when selecting an item', async () => {
  const onValueChange = vi.fn();
  render(<TestLookupField onValueChange={onValueChange} />);

  const input = screen.getByLabelText('LookupField');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  const option = screen.getByRole('option', { name: '/pricing' });
  fireEvent.click(option);

  expect(screen.getByText('/pricing')).toBeVisible();
  fireEvent.focus(input);
  expect(input).toHaveValue('/pricing');
  expect(onValueChange).toHaveBeenCalledExactlyOnceWith('/pricing');
  await waitFor(() =>
    expect(queryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        search: '/pricing',
        websiteId: 'website-1',
        type: 'path',
      }),
    ),
  );
});
