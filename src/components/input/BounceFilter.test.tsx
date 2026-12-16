import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { BounceFilter } from './BounceFilter';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  query: {} as { excludeBounce?: string },
  updateParams: vi.fn((params: unknown) => params),
}));

vi.mock('@/components/hooks/useMessages', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels: { excludeBounce: 'Exclude bounce visits' },
  }),
}));
vi.mock('@/components/hooks/useNavigation', () => ({
  useNavigation: () => ({
    router: { push: mocks.push },
    query: mocks.query,
    updateParams: mocks.updateParams,
  }),
}));

beforeEach(() => {
  mocks.push.mockReset();
  mocks.updateParams.mockClear();
  mocks.query = {};
});

test('adds the bounce exclusion to the URL', async () => {
  const { user } = render(<BounceFilter />);

  await user.click(screen.getByRole('checkbox', { name: 'Exclude bounce visits' }));

  expect(mocks.updateParams).toHaveBeenCalledWith({ excludeBounce: 'true' });
  expect(mocks.push).toHaveBeenCalledWith({ excludeBounce: 'true' });
});

test('removes the bounce exclusion from the URL', async () => {
  mocks.query = { excludeBounce: 'true' };
  const { user } = render(<BounceFilter />);

  await user.click(screen.getByRole('checkbox', { name: 'Exclude bounce visits' }));

  expect(mocks.updateParams).toHaveBeenCalledWith({ excludeBounce: undefined });
  expect(mocks.push).toHaveBeenCalledWith({ excludeBounce: undefined });
});
