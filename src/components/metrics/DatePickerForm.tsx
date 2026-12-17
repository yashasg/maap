import { Button, Field, getInputStyles, RadioButtonGroup, Stack, useTheme2 } from '@grafana/ui';
import {
  endOfDay,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isValid,
  parseISO,
  startOfDay,
} from 'date-fns';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useMessages } from '@/components/hooks';

const FILTER_DAY = 'filter-day';
const FILTER_RANGE = 'filter-range';

function formatInputDate(value?: Date) {
  return value && isValid(value) ? format(value, 'yyyy-MM-dd') : '';
}

function parseInputDate(value: string) {
  const date = parseISO(value);

  return isValid(date) ? date : undefined;
}

export function DatePickerForm({
  startDate: defaultStartDate,
  endDate: defaultEndDate,
  minDate,
  maxDate,
  onChange,
  onClose,
}: {
  startDate?: Date;
  endDate?: Date;
  minDate?: Date;
  maxDate?: Date;
  onChange: (value: string) => void;
  onClose: () => void;
}) {
  const today = new Date();
  const hasValidStartDate = defaultStartDate ? isValid(defaultStartDate) : false;
  const hasValidEndDate = defaultEndDate ? isValid(defaultEndDate) : false;
  const validStartDate = hasValidStartDate && defaultStartDate ? defaultStartDate : today;
  const validEndDate = hasValidEndDate && defaultEndDate ? defaultEndDate : today;
  const [mode, setMode] = useState(
    hasValidStartDate && hasValidEndDate && isSameDay(validStartDate, validEndDate)
      ? FILTER_DAY
      : FILTER_RANGE,
  );
  const [dateValue, setDateValue] = useState(formatInputDate(validStartDate));
  const [startValue, setStartValue] = useState(formatInputDate(validStartDate));
  const [endValue, setEndValue] = useState(formatInputDate(validEndDate));
  const dayInput = useRef<HTMLInputElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const { t, labels } = useMessages();
  const input = getInputStyles({ theme: useTheme2() }).input;
  const date = parseInputDate(dateValue);
  const startDate = parseInputDate(startValue);
  const endDate = parseInputDate(endValue) ?? startDate;
  const minValue = formatInputDate(minDate);
  const maxValue = formatInputDate(maxDate);

  const outsideBounds = (value?: Date) =>
    !value ||
    Boolean(minDate && isBefore(startOfDay(value), startOfDay(minDate))) ||
    Boolean(maxDate && isAfter(startOfDay(value), startOfDay(maxDate)));
  const disabled =
    mode === FILTER_DAY
      ? outsideBounds(date)
      : outsideBounds(startDate) ||
        outsideBounds(endDate) ||
        Boolean(startDate && endDate && isAfter(startDate, endDate));

  useEffect(() => {
    (mode === FILTER_DAY ? dayInput : startInput).current?.focus();
  }, [mode]);

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;

    if (mode === FILTER_DAY && date) {
      onChange(`range:${startOfDay(date).getTime()}:${endOfDay(date).getTime()}`);
    } else if (startDate && endDate) {
      onChange(`range:${startOfDay(startDate).getTime()}:${endOfDay(endDate).getTime()}`);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <form onSubmit={handleSave} onKeyDown={handleKeyDown}>
      <Stack direction="column" gap={2}>
        <RadioButtonGroup
          aria-label={t(labels.selectDate)}
          value={mode}
          options={[
            { label: t(labels.singleDay), value: FILTER_DAY },
            { label: t(labels.dateRange), value: FILTER_RANGE },
          ]}
          onChange={setMode}
        />
        {mode === FILTER_DAY ? (
          <Field label={t(labels.singleDay)} noMargin>
            <input
              ref={dayInput}
              aria-label={t(labels.singleDay)}
              className={input}
              type="date"
              value={dateValue}
              min={minValue || undefined}
              max={maxValue || undefined}
              required
              onChange={event => setDateValue(event.currentTarget.value)}
            />
          </Field>
        ) : (
          <Stack gap={2} wrap>
            <Field label={t(labels.startDate)} noMargin>
              <input
                ref={startInput}
                aria-label={t(labels.startDate)}
                className={input}
                type="date"
                value={startValue}
                min={minValue || undefined}
                max={maxValue || undefined}
                required
                onChange={event => setStartValue(event.currentTarget.value)}
              />
            </Field>
            <Field label={t(labels.endDate)} noMargin>
              <input
                aria-label={t(labels.endDate)}
                className={input}
                type="date"
                value={endValue}
                min={startValue || minValue || undefined}
                max={maxValue || undefined}
                onChange={event => setEndValue(event.currentTarget.value)}
              />
            </Field>
          </Stack>
        )}
        <Stack justifyContent="flex-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t(labels.cancel)}
          </Button>
          <Button type="submit" disabled={disabled}>
            {t(labels.apply)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
