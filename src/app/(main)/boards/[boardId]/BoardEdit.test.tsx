import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { BoardComponentConfig } from '@/lib/types';
import { render, screen, within } from '@/test/render';
import { BoardComponentSelect } from './BoardComponentSelect';
import { BoardEditBody } from './BoardEditBody';
import { BoardEditColumn } from './BoardEditColumn';

const edit = vi.hoisted(() => ({
  preview: vi.fn(),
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
vi.mock('./BoardComponentRenderer', () => ({
  BoardComponentRenderer: ({
    config,
    isPreview,
  }: {
    config: BoardComponentConfig;
    isPreview?: boolean;
  }) => {
    if (isPreview) edit.preview(config);
    return null;
  },
}));

test('opens directly on the saved preview and keeps a draft when the board refreshes', () => {
  edit.preview.mockClear();
  const editor = () => (
    <BoardComponentSelect
      boardType="website"
      boardEntityType="website"
      boardEntityId="site"
      initialConfig={{ type: 'TextBlock', title: 'Saved', props: { text: 'Original' } }}
      onSelect={vi.fn()}
      onClose={vi.fn()}
    />
  );
  const { rerender } = render(editor());
  expect(edit.preview).toHaveBeenCalledExactlyOnceWith({
    type: 'TextBlock',
    props: { text: 'Original' },
  });
  const title = screen.getByLabelText('Title');
  fireEvent.change(title, { target: { value: 'Draft' } });
  rerender(editor());
  expect(title).toHaveValue('Draft');
});

test('edits a saved multi-event widget in one modal and preserves earlier event names', async () => {
  edit.preview.mockClear();
  const save = vi.fn();
  const { user } = render(
    <BoardEditColumn
      id="a"
      canEdit
      component={{ type: 'EventsChart', title: 'Checkout', props: { eventNames: 'signup, pur' } }}
      onRemove={vi.fn()}
      onSetComponent={save}
    />,
  );
  const editButton = screen.getByRole('button', { name: 'Edit' });
  editButton.focus();
  await user.keyboard('{Enter}');
  const dialog = within(screen.getByRole('dialog', { name: 'Select component' }));
  expect(dialog.getByLabelText('Title')).toHaveValue('Checkout');
  const events = within(dialog.getByRole('group', { name: 'Events' }));
  expect(
    events.getByRole('button', { name: /Events chart Custom events over time/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(edit.preview.mock.calls[0][0]).toMatchObject({
    type: 'EventsChart',
    props: { eventNames: 'signup, pur', limit: 10 },
  });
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
    <BoardEditColumn
      id="a"
      canEdit
      component={{ type: 'EventStatCard', props: { mode: 'ratio' } }}
      onRemove={vi.fn()}
      onSetComponent={save}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const button = screen.getByRole('button', { name: 'Save' });
  expect(button).toBeDisabled();
  const modes = within(screen.getByRole('radiogroup', { name: 'Mode' }));
  expect(modes.getByRole('radio', { name: 'Ratio' })).toBeChecked();
  await user.click(modes.getByRole('radio', { name: 'Single count' }));
  expect(screen.queryByLabelText('Denominator event')).not.toBeInTheDocument();
  expect(button).toBeEnabled();
  await user.click(modes.getByRole('radio', { name: 'Ratio' }));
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
