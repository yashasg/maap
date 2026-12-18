import { act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { BoardViewBody } from './BoardViewBody';

const board = {
  type: 'website',
  parameters: {
    websiteId: 'site',
    rows: ['First', 'Second', 'Third', undefined].map(title => ({
      id: title || 'untitled',
      columns: [{ id: 'widget', component: { type: 'EventStatCard', title } }],
    })),
  },
};

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useBoard: () => ({ board }),
}));
vi.mock('../useBoardEntityAvailability', () => ({
  useBoardEntityAvailability: () => ({ isLoading: false, isUnavailable: false }),
}));
vi.mock('./BoardComponentRenderer', () => ({
  BoardComponentRenderer: ({ config }) => <input aria-label={config.title} />,
}));

afterEach(() => vi.unstubAllGlobals());

test('mounts visible widgets immediately and keeps revealed widgets mounted', async () => {
  const disconnect = vi.fn();
  const report = new Map<Element, (visible: boolean) => void>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private notify: (entries: { isIntersecting: boolean }[]) => void) {}
      observe(node: Element) {
        report.set(node, visible => this.notify([{ isIntersecting: visible }]));
      }
      disconnect = disconnect;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return new DOMRect(0, this.getAttribute('aria-label') === 'First' ? 0 : 2000, 300, 200);
  });
  const { user, unmount } = render(<BoardViewBody showEntityBadges={false} />);
  expect(screen.getByRole('textbox', { name: 'First' })).toBeVisible();
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  expect(screen.getByRole('heading', { name: 'Third' })).toBeVisible();
  expect(screen.getByRole('group', { name: 'Event statistic' })).toHaveAttribute('tabindex', '0');

  const second = screen.getByRole('group', { name: 'Second' });
  act(() => report.get(second)(false));
  expect(screen.queryByRole('textbox', { name: 'Second' })).toBeNull();
  act(() => report.get(second)(true));
  const field = screen.getByRole('textbox', { name: 'Second' });
  await user.type(field, 'selection');
  act(() => report.get(second)(false));
  expect(screen.getByRole('textbox', { name: 'Second' })).toHaveValue('selection');
  expect(disconnect).toHaveBeenCalledTimes(1);

  await user.tab();
  expect(screen.getByRole('group', { name: 'Third' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('textbox', { name: 'Third' })).toHaveFocus();
  expect(disconnect).toHaveBeenCalledTimes(2);
  unmount();
  expect(disconnect).toHaveBeenCalledTimes(3);
});

test('renders the whole board without IntersectionObserver', () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  render(<BoardViewBody showEntityBadges={false} />);
  expect(screen.getAllByRole('textbox')).toHaveLength(4);
});
