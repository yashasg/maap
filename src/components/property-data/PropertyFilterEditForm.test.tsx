import { expect, test, vi } from 'vitest';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import { render, screen } from '@/test/render';
import { PropertyFilterEditForm } from './PropertyFilterEditForm';

vi.mock('./PropertyFilters', () => ({ PropertyFilters: () => null }));

test('reset only clears the draft and apply commits it before closing', async () => {
  const onApply = vi.fn();
  const onClose = vi.fn();
  const { user } = render(
    <PropertyFilterEditForm
      source="event"
      websiteId="app"
      value={[
        {
          propertyName: 'plan',
          dataType: DATA_TYPE.string,
          operator: OPERATORS.equals,
          value: 'pro',
        },
      ]}
      onApply={onApply}
      onClose={onClose}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Reset' }));
  expect(onApply).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(onApply).toHaveBeenCalledExactlyOnceWith([]);
  expect(onApply).toHaveBeenCalledBefore(onClose);
});
