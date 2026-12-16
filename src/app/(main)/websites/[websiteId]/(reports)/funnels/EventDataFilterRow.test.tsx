import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { GoalEditForm } from '../goals/GoalEditForm';

const { save, goal } = vi.hoisted(() => ({
  save: vi.fn(),
  goal: {
    name: 'Upgrade',
    parameters: {
      type: 'event',
      value: 'purchase',
      filters: [{ property: 'tier', operator: 'eq', value: 'basic' }],
    },
  },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useGoalDefinitionQuery: () => ({ data: goal }),
  useUpdateQuery: () => ({ mutateAsync: save }),
  useWebsiteValuesQuery: () => ({ data: [{ value: 'purchase' }] }),
  useApi: () => ({ useQuery: () => ({ data: [] }) }),
}));

test('validates and submits nested free-text filters through the real goal form', async () => {
  const { user } = render(<GoalEditForm websiteId="site" id="goal" />);
  const submit = screen.getByRole('button', { name: 'Save' });
  const property = screen.getByLabelText('PropertySelect');
  await user.click(property);
  expect(property).toHaveValue('tier');
  await user.clear(property);
  await user.click(submit);
  expect(save).not.toHaveBeenCalled();
  await user.click(property);
  fireEvent.change(property, { target: { value: 'plan' } });
  await user.click(screen.getByLabelText('ValueSelect'));
  fireEvent.change(screen.getByLabelText('ValueSelect'), { target: { value: 'pro' } });
  await user.click(screen.getByRole('combobox', { name: 'Filter operator' }));
  await user.keyboard('{ArrowDown}{Enter}');
  await user.click(submit);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save.mock.calls[0][0].parameters).toEqual({
    type: 'event',
    value: 'purchase',
    filters: [{ property: 'plan', operator: 'neq', value: 'pro' }],
  });
});
