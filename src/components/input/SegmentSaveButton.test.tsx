import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { SegmentSaveButton } from './SegmentSaveButton';

vi.mock('@/app/(main)/websites/[websiteId]/segments/SegmentEditForm', () => ({
  SegmentEditForm: ({ websiteId, onClose }) => (
    <>
      <span>{websiteId}</span>
      <button onClick={onClose}>Close segment editor</button>
    </>
  ),
}));

test('opens the segment editor and lets its close callback dismiss the dialog', async () => {
  const { user } = render(<SegmentSaveButton websiteId="website-1" />);

  await user.click(screen.getByRole('button', { name: 'Segment' }));
  expect(await screen.findByRole('dialog', { name: 'Segment' })).toBeVisible();
  expect(screen.getByText('website-1')).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Close segment editor' }));
  expect(screen.queryByRole('dialog', { name: 'Segment' })).not.toBeInTheDocument();
});
