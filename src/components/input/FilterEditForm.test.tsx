import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FilterEditForm } from './FilterEditForm';

vi.mock('@/components/input/FieldFilters', () => ({
  FieldFilters: () => <div>FieldFilters</div>,
}));

vi.mock('@/components/input/SegmentFilters', () => ({
  SegmentFilters: () => <div>SegmentFilters</div>,
}));

vi.mock('@/components/property-data/PropertyFilters', () => ({
  PropertyFilters: ({ source }: { source: string }) => <div>{`${source} PropertyFilters`}</div>,
}));

test.each(['/websites/test/events', '/websites/test/app-reports/dashboards'])(
  'shows event and session property tabs on %s',
  route => {
    render(<FilterEditForm websiteId="test-website" />, { route });

    expect(screen.getByRole('tab', { name: 'Event Properties' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
  },
);

test('hides the event property tab on sessions', () => {
  render(<FilterEditForm websiteId="test-website" />, {
    route: '/websites/test/sessions',
  });

  expect(screen.queryByRole('tab', { name: 'Event Properties' })).not.toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
});
