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

test('links tabs to panels and supports arrow-key navigation', async () => {
  const { user } = render(<FilterEditForm websiteId="test-website" />, {
    route: '/websites/test/app-reports/dashboards',
  });
  const fieldsTab = screen.getByRole('tab', { name: 'Fields' });
  const fieldsPanel = screen.getByRole('tabpanel');

  expect(fieldsTab).toHaveAttribute('aria-controls', fieldsPanel.id);
  expect(fieldsPanel).toHaveAttribute('aria-labelledby', fieldsTab.id);

  fieldsTab.focus();
  await user.keyboard('{ArrowRight}');

  const segmentsTab = screen.getByRole('tab', { name: 'Segments' });
  expect(segmentsTab).toHaveFocus();
  expect(segmentsTab).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', segmentsTab.id);
});
