import { expect, test, vi } from 'vitest';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import { render, screen } from '@/test/render';
import { PropertyFilterBar } from './PropertyFilterBar';

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      clearAll: 'Clear all',
      is: 'is',
    },
  }),
}));

test('renders a removable chip with field, operator, and value identity', async () => {
  const onChange = vi.fn();
  const { user } = render(
    <PropertyFilterBar
      filters={[
        {
          propertyName: 'plan',
          dataType: DATA_TYPE.string,
          operator: OPERATORS.equals,
          value: 'pro',
        },
      ]}
      onChange={onChange}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Remove tag: plan is pro' }));

  expect(onChange).toHaveBeenCalledWith([]);
});
