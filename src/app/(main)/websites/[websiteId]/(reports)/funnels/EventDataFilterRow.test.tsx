import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { GoalEditForm } from '../goals/GoalEditForm';
import { FunnelEditForm } from './FunnelEditForm';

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
  useFunnelDefinitionQuery: () => ({
    data: {
      name: 'Funnel',
      description: 'Release',
      parameters: {
        window: 60,
        steps: [
          { type: 'path', value: '/start' },
          {
            type: 'event',
            value: 'purchase',
            filters: [{ property: 'plan', operator: 'eq', value: 'pro' }],
          },
          { type: 'path', value: '/done' },
        ],
      },
    },
  }),
  useUpdateQuery: () => ({ mutate: save }),
  useWebsiteValuesQuery: () => ({ data: [{ value: 'purchase' }] }),
  useApi: () => ({ useQuery: () => ({ data: [] }) }),
}));

test('removing a funnel step preserves the next step’s nested rule and rejects too few steps', async () => {
  save.mockClear();
  const { user } = render(<FunnelEditForm websiteId="site" id="funnel" />);
  const remove = () => screen.getAllByRole('button', { name: /Remove step/ })[0];
  await user.click(remove());
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save.mock.calls[0][0].parameters.steps).toEqual([
    {
      type: 'event',
      value: 'purchase',
      filters: [{ property: 'plan', operator: 'eq', value: 'pro' }],
    },
    { type: 'path', value: '/done', filters: [] },
  ]);
  await user.click(remove());
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('At least two steps');
  expect(save).toHaveBeenCalledTimes(1);
});

test('validates and submits nested free-text filters through the real goal form', async () => {
  save.mockClear();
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
