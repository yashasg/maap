import { fireEvent } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { DatePickerForm } from './DatePickerForm';

describe('DatePickerForm', () => {
  test('rejects reversed defaults and preserves an existing year-crossing selection', () => {
    const startDate = new Date(2025, 11, 29);
    const endDate = new Date(2026, 0, 2);
    const onChange = vi.fn();
    const props = { onChange, onClose: vi.fn() };
    const { rerender } = render(
      <DatePickerForm {...props} startDate={endDate} endDate={startDate} />,
    );
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    rerender(<DatePickerForm key="valid" {...props} startDate={startDate} endDate={endDate} />);
    expect(screen.getByLabelText('Start date')).toHaveValue('2025-12-29');
    expect(screen.getByLabelText('End date')).toHaveValue('2026-01-02');
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      `range:${+startDate}:${+new Date(2026, 0, 2, 23, 59, 59, 999)}`,
    );
  });

  test('applies an edited range with local start and end-of-day timestamps', () => {
    const onChange = vi.fn();

    render(
      <DatePickerForm
        startDate={new Date(2026, 0, 10)}
        endDate={new Date(2026, 0, 20)}
        onChange={onChange}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Start date'), {
      target: { value: '2026-03-08' },
    });
    fireEvent.change(screen.getByLabelText('End date'), {
      target: { value: '2026-03-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(onChange).toHaveBeenCalledWith(
      `range:${new Date(2026, 2, 8).getTime()}:${new Date(2026, 2, 10, 23, 59, 59, 999).getTime()}`,
    );
  });

  test('treats a cleared range end as the same day', () => {
    const onChange = vi.fn();

    render(
      <DatePickerForm
        startDate={new Date(2026, 0, 10)}
        endDate={new Date(2026, 0, 20)}
        onChange={onChange}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Start date'), {
      target: { value: '2026-01-15' },
    });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(onChange).toHaveBeenCalledWith(
      `range:${new Date(2026, 0, 15).getTime()}:${new Date(2026, 0, 15, 23, 59, 59, 999).getTime()}`,
    );
  });

  test('switches to single-day mode, focuses its native input and applies one day', () => {
    const onChange = vi.fn();
    render(
      <DatePickerForm
        startDate={new Date(2026, 0, 10)}
        endDate={new Date(2026, 0, 20)}
        onChange={onChange}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText('Single day'));
    const input = screen.getByLabelText('Single day', { selector: 'input[type="date"]' });
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: '2026-11-02' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(onChange).toHaveBeenCalledWith(
      `range:${new Date(2026, 10, 2).getTime()}:${new Date(2026, 10, 2, 23, 59, 59, 999).getTime()}`,
    );
  });

  test('enforces min, max and range ordering without rejecting max-date times', () => {
    const onChange = vi.fn();

    render(
      <DatePickerForm
        startDate={new Date(2026, 0, 10)}
        endDate={new Date(2026, 0, 20, 23, 59, 59, 999)}
        minDate={new Date(2026, 0, 1, 12)}
        maxDate={new Date(2026, 0, 20, 12)}
        onChange={onChange}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Start date')).toHaveAttribute('min', '2026-01-01');
    expect(screen.getByLabelText('End date')).toHaveAttribute('max', '2026-01-20');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Start date'), {
      target: { value: '2026-01-21' },
    });
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  });

  test('cancels from the button or Escape without applying', () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    const parentKeyDown = vi.fn();
    document.addEventListener('keydown', parentKeyDown);
    const { rerender } = render(
      <DatePickerForm
        startDate={new Date(2026, 0, 10)}
        endDate={new Date(2026, 0, 20)}
        onChange={onChange}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <DatePickerForm
        startDate={new Date(2026, 0, 10)}
        endDate={new Date(2026, 0, 20)}
        onChange={onChange}
        onClose={onClose}
      />,
    );
    fireEvent.keyDown(screen.getByLabelText('Start date'), { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onChange).not.toHaveBeenCalled();
    expect(parentKeyDown).not.toHaveBeenCalled();
    document.removeEventListener('keydown', parentKeyDown);
  });

  test('falls back from invalid defaults without emitting NaN', () => {
    const onChange = vi.fn();

    render(
      <DatePickerForm
        startDate={new Date(NaN)}
        endDate={new Date(NaN)}
        onChange={onChange}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toMatch(/^range:\d+:\d+$/);
  });
});
