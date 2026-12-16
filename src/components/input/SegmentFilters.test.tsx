import type { ReactNode } from 'react';
import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { SegmentFilters } from './SegmentFilters';

vi.mock('@/components/hooks', () => ({
  useWebsiteSegmentsQuery: () => ({
    data: {
      data: [
        { id: 'segment-1', name: 'Paid users' },
        { id: 'segment-2', name: 'Trial users' },
      ],
    },
    isLoading: false,
    isFetching: false,
  }),
}));
vi.mock('@/components/common/LoadingPanel', () => ({
  LoadingPanel: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

test('preserves the saved selection and emits the segment identity', async () => {
  const onChange = vi.fn();
  const { user } = render(
    <SegmentFilters websiteId="website-1" segmentId="segment-1" onChange={onChange} />,
  );

  expect(screen.getByRole('button', { name: 'Paid users' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await user.click(screen.getByRole('button', { name: 'Trial users' }));

  expect(onChange).toHaveBeenCalledWith('segment-2', 'segment');
});
