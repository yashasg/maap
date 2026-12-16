import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { ChartAnnotationMarkers } from './ChartAnnotationMarkers';

const marker = {
  annotations: [
    {
      id: 'ann-1',
      date: new Date('2026-01-15T00:00:00Z'),
      label: 'Release v2',
      isClickable: true,
    },
  ],
  x: 40,
  y: 20,
};

test('keeps annotation markers keyboard clickable', async () => {
  const onClick = vi.fn();
  const { user } = render(<ChartAnnotationMarkers markers={[marker]} onClick={onClick} />);
  const button = screen.getByRole('button', { name: 'Release v2' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(onClick).toHaveBeenCalledWith(marker.annotations);
});

test('keeps the interactive tooltip action available', async () => {
  const onMoreClick = vi.fn();
  const { user } = render(<ChartAnnotationMarkers markers={[marker]} onMoreClick={onMoreClick} />);

  await user.hover(screen.getByRole('button', { name: 'Release v2' }));
  const viewButton = await waitFor(() => screen.getByRole('button', { name: 'View' }));
  // jsdom has no geometry for Floating UI's safe pointer polygon.
  fireEvent.click(viewButton);

  expect(onMoreClick).toHaveBeenCalledWith(marker.annotations);
});
