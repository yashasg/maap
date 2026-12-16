import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { GrafanaTheme } from '@/app/GrafanaTheme';
import { render, screen, within } from '@/test/render';
import { BoardEditBody } from './BoardEditBody';
import { BoardEditColumn } from './BoardEditColumn';

const edit = vi.hoisted(() => ({
  updateBoard: vi.fn(),
  registerLayoutGetter: vi.fn(),
  board: {
    type: 'website',
    parameters: {
      websiteId: 'site',
      rows: [
        {
          id: 'row',
          size: 80,
          columns: [
            { id: 'a', size: 45 },
            { id: 'b', size: 55 },
          ],
        },
      ],
    },
  },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useMobile: () => ({ isMobile: false }),
  useBoard: () => edit,
  useApi: () => ({
    useQuery: ({ queryKey }: { queryKey: string[] }) => ({
      data: queryKey[0] === 'board:event-name-options' ? [{ x: 'purchase', y: 3 }] : undefined,
    }),
  }),
  useDateParameters: () => ({ startAt: 1, endAt: 2 }),
  useFilterParameters: () => ({}),
}));
vi.mock('../useBoardEntityAvailability', () => ({
  useBoardEntityAvailability: () => ({ isLoading: false, isUnavailable: false }),
}));
vi.mock('./BoardComponentRenderer', () => ({ BoardComponentRenderer: () => null }));

test('edits a saved multi-event widget in one modal and preserves earlier event names', async () => {
  const save = vi.fn();
  const { user } = render(
    <GrafanaTheme>
      <BoardEditColumn
        id="a"
        canEdit
        component={{ type: 'EventsChart', title: 'Checkout', props: { eventNames: 'signup, pur' } }}
        onRemove={vi.fn()}
        onSetComponent={save}
      />
    </GrafanaTheme>,
  );
  const editButton = screen.getByRole('button', { name: 'Edit' });
  editButton.focus();
  await user.keyboard('{Enter}');
  const dialog = within(screen.getByRole('dialog', { name: 'Select component' }));
  expect(dialog.getByLabelText('Title')).toHaveValue('Checkout');
  const input = dialog.getByLabelText('Event names');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  const purchase = await screen.findByRole('option', { name: 'purchase' });
  expect(document.getElementById('grafana-portal-container')).toContainElement(purchase);
  await user.click(purchase);
  await user.click(dialog.getByRole('button', { name: 'Save' }));
  expect(save).toHaveBeenCalledWith(
    'a',
    expect.objectContaining({
      type: 'EventsChart',
      title: 'Checkout',
      props: expect.objectContaining({ eventNames: 'signup, purchase' }),
    }),
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(editButton).toHaveFocus();
});

test('requires a denominator before saving a ratio and discards cancelled edits', async () => {
  const save = vi.fn();
  const { user } = render(
    <GrafanaTheme>
      <BoardEditColumn
        id="a"
        canEdit
        component={{ type: 'EventStatCard', props: { mode: 'ratio' } }}
        onRemove={vi.fn()}
        onSetComponent={save}
      />
    </GrafanaTheme>,
  );
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const button = screen.getByRole('button', { name: 'Save' });
  expect(button).toBeDisabled();
  const denominator = screen.getByLabelText('Denominator event');
  fireEvent.focus(denominator);
  fireEvent.change(denominator, { target: { value: 'started' } });
  expect(button).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(save).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('keeps row bounds and saved columns when adding a column from the keyboard', async () => {
  const { user } = render(<BoardEditBody />);
  expect(screen.getByRole('button', { name: 'Move row up' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(screen.getByRole('button', { name: 'Move row down' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  screen.getByRole('button', { name: 'Add column' }).focus();
  await user.keyboard('{Enter}');
  expect(edit.updateBoard).toHaveBeenCalledWith({
    parameters: {
      websiteId: 'site',
      rows: [
        {
          id: 'row',
          size: 80,
          columns: [
            { id: 'a', size: 45 },
            { id: 'b', size: 55 },
            { id: expect.any(String), component: null },
          ],
        },
      ],
    },
  });
  expect(edit.registerLayoutGetter).toHaveBeenCalledWith(expect.any(Function));
});
