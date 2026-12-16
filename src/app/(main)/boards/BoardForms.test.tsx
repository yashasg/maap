import { expect, test, vi } from 'vitest';
import { render, screen, within } from '@/test/render';
import { BoardShareCreateForm } from './[boardId]/BoardShareCreateForm';
import { BoardCloneButton } from './BoardCloneButton';

const board = vi.hoisted(() => ({
  name: 'Launch',
  type: 'website',
  teamId: 'original',
  parameters: {
    websiteId: 'site',
    rows: [
      {
        id: 'first',
        size: 65,
        columns: [
          { id: 'widget', size: 100, component: { type: 'TextBlock', props: { text: 'Notes' } } },
        ],
      },
    ],
  },
}));
const getBoard = vi.fn(() => ({ data: board }));
const submit = vi.fn();
vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useLoginQuery: () => ({ user: { role: 'user' } }),
  useBoardQuery: () => getBoard(),
  useUpdateQuery: (path: string) => ({ mutate: (data: object) => submit(path, data) }),
}));
vi.mock('@/components/input/WebsiteSelect', () => ({
  WebsiteSelect: ({ teamId, value }: { teamId: string; value: string }) => (
    <span>
      {teamId}/{value}
    </span>
  ),
}));

test('does not mount the clone form until opened, then preserves entity and saved layout', async () => {
  const { user } = render(<BoardCloneButton boardId="board" />);
  expect(getBoard).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Clone' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(await dialog.findByText('original/site')).toBeVisible();
  expect(dialog.getByLabelText('Name')).toHaveValue('Launch copy');
  await user.click(dialog.getByRole('button', { name: 'Clone' }));
  expect(submit).toHaveBeenCalledWith('/boards/board/clone', {
    name: 'Launch copy',
    description: '',
    parameters: board.parameters,
  });
});

test('shares retain explicit false filter permissions and the selected theme', async () => {
  const { user } = render(<BoardShareCreateForm boardId="board" />);
  await user.type(screen.getByLabelText('Name'), 'Newsletter');
  const filter = screen.getByRole('checkbox', { name: 'Filters' });
  expect(filter).toBeChecked();
  await user.click(filter);
  await user.click(screen.getByRole('button', { name: 'Dark' }));
  await user.click(screen.getByRole('button', { name: 'Add' }));
  expect(submit).toHaveBeenCalledWith('/boards/board/shares', {
    name: 'Newsletter',
    parameters: { allowFilter: false, theme: 'dark' },
  });
});
