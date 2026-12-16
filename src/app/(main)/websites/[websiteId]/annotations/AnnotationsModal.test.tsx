import { fireEvent } from '@testing-library/react';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';
import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { AnnotationEditForm } from './AnnotationEditForm';
import { AnnotationsModal } from './AnnotationsModal';

const mockUseWebsiteAnnotationsQuery = vi.fn();
const mutate = vi.fn();
const timezone = 'America/New_York';

vi.mock('@/components/charts/ChartAnnotationMarkers', () => ({
  formatAnnotationDate: () => '',
}));

vi.mock('@/components/hooks', () => ({
  useLocale: () => ({ locale: 'en-US' }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      addNote: 'Add note',
      all: 'All',
      current: 'Current',
      date: 'Date',
      dateRange: 'date range',
      note: 'Note',
      notes: 'Notes',
      save: 'Save',
      cancel: 'Cancel',
      required: 'Required',
    },
    messages: {
      noDataAvailable: 'No data available',
      maxLength: 'Too long',
    },
  }),
  useMobile: () => ({ isMobile: false }),
  useNavigation: () => ({ router: { push: vi.fn() }, updateParams: vi.fn() }),
  useShare: () => null,
  useTimezone: () => ({
    fromUtc: (date: Date) => toZonedTime(date, timezone),
    toUtc: (date: Date) => fromZonedTime(date, timezone),
  }),
  useUpdateQuery: () => ({ mutate }),
  useWebsiteAnnotationsQuery: (...args: unknown[]) => mockUseWebsiteAnnotationsQuery(...args),
}));

vi.mock('@/components/input/FilterButtons', () => ({
  FilterButtons: ({ onChange }: { onChange: (value: string) => void }) => (
    <button type="button" onClick={() => onChange('all')}>
      All notes
    </button>
  ),
}));

beforeEach(() => {
  mockUseWebsiteAnnotationsQuery.mockClear();
  mockUseWebsiteAnnotationsQuery.mockReturnValue({
    data: { data: [], count: 0 },
    isLoading: false,
  });
});

test('validates the note and submits midnight in the report timezone across daylight savings', async () => {
  const { user } = render(
    <AnnotationEditForm
      websiteId="site"
      annotation={{
        websiteId: 'site',
        id: 'a',
        note: 'Before',
        date: '2026-03-08T04:00:00.000Z',
        allDay: true,
      }}
    />,
  );
  const date = screen.getByLabelText('Date');
  const note = screen.getByLabelText('Note');
  expect(date).toHaveValue('2026-03-07');
  fireEvent.change(date, { target: { value: '2026-03-09' } });
  fireEvent.change(note, { target: { value: 'a'.repeat(501) } });
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Too long');
  expect(mutate).not.toHaveBeenCalled();
  fireEvent.change(note, { target: { value: 'After' } });
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(mutate).toHaveBeenCalledWith(
    { note: 'After', date: '2026-03-09T04:00:00.000Z', allDay: true },
    expect.any(Object),
  );
});

test('defaults to the supplied date range and can show all notes', async () => {
  const { user } = render(
    <AnnotationsModal websiteId="website-1" range={{ startAt: 1000, endAt: 2000 }} />,
  );

  expect(mockUseWebsiteAnnotationsQuery).toHaveBeenLastCalledWith('website-1', {
    page: 1,
    pageSize: 20,
    startAt: 1000,
    endAt: 2000,
  });

  await user.click(screen.getByRole('button', { name: 'All notes' }));

  expect(mockUseWebsiteAnnotationsQuery).toHaveBeenLastCalledWith('website-1', {
    page: 1,
    pageSize: 20,
  });
});
