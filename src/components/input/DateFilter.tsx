import { Button, getInputStyles, useTheme2 } from '@grafana/ui';
import { differenceInDays, isSameDay, isValid } from 'date-fns';
import { type CSSProperties, forwardRef, useEffect, useRef, useState } from 'react';
import { useLocale, useMessages } from '@/components/hooks';
import { DatePickerForm } from '@/components/metrics/DatePickerForm';
import { formatDate, getMaxSelectableDate, parseDateRange } from '@/lib/date';
import { DialogButton } from './DialogButton';

export interface DateFilterProps {
  value?: string;
  onChange?: (value: string) => void;
  showAllTime?: boolean;
  renderDate?: boolean;
  placement?: string;
  className?: string;
  buttonProps?: {
    style?: CSSProperties;
  };
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  isDisabled?: boolean;
  name?: string;
  onBlur?: () => void;
  'aria-label'?: string;
}

const EXTENDED_VALUES = new Set(['6month', '12month', 'all']);

export const DateFilter = forwardRef<HTMLSelectElement, DateFilterProps>(function DateFilter(
  {
    value,
    onChange,
    showAllTime,
    renderDate,
    className,
    buttonProps,
    placeholder,
    autoFocus,
    disabled,
    isDisabled,
    name,
    onBlur,
    'aria-label': ariaLabel,
  },
  forwardedRef,
) {
  const { t, labels } = useMessages();
  const { locale } = useLocale();
  const input = getInputStyles({ theme: useTheme2() }).input;
  const [showPicker, setShowPicker] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const selectRef = useRef<HTMLSelectElement>(null);
  const restorePickerFocus = useRef(false);
  const { startDate, endDate } = parseDateRange(value) || {};

  useEffect(() => {
    if (!showPicker && restorePickerFocus.current) {
      restorePickerFocus.current = false;
      selectRef.current?.focus();
    }
  }, [showPicker]);

  const selectedValue = value?.endsWith(':all') ? 'all' : value;
  const isExtendedSelected = Boolean(selectedValue && EXTENDED_VALUES.has(selectedValue));
  const showExtended = showMore || isExtendedSelected;

  const recentOptions = [
    { label: t(labels.today), value: '0day' },
    { label: t(labels.lastHours, { x: 24 }), value: '24hour' },
    { label: t(labels.lastDays, { x: 7 }), value: '7day' },
    { label: t(labels.lastDays, { x: 30 }), value: '30day' },
    { label: t(labels.lastDays, { x: 90 }), value: '90day' },
  ];

  const calendarOptions = [
    { label: t(labels.thisWeek), value: '0week' },
    { label: t(labels.thisMonth), value: '0month' },
    { label: t(labels.thisYear), value: '0year' },
  ];

  const extendedOptions = [
    { label: t(labels.lastMonths, { x: 6 }), value: '6month' },
    { label: t(labels.lastMonths, { x: 12 }), value: '12month' },
    ...(showAllTime ? [{ label: t(labels.allTime), value: 'all' }] : []),
  ];

  const advancedOptions = [
    ...(showExtended ? extendedOptions : []),
    { label: t(labels.customRange), value: 'custom' },
  ];

  const handleChange = (nextValue: string) => {
    if (nextValue === 'custom') {
      restorePickerFocus.current = true;
      setShowPicker(true);
      return;
    }
    onChange?.(nextValue);
  };

  const handlePickerChange = (nextValue: string) => {
    setShowPicker(false);
    onChange?.(nextValue);
  };

  const renderDateLabel =
    (value?.startsWith('range') || renderDate) &&
    startDate &&
    endDate &&
    isValid(startDate) &&
    isValid(endDate)
      ? differenceInDays(endDate, startDate) === 0
        ? formatDate(startDate, 'PP', locale)
        : `${formatDate(startDate, 'PP', locale)}${
            isSameDay(startDate, endDate) ? '' : ` — ${formatDate(endDate, 'PP', locale)}`
          }`
      : undefined;

  return (
    <>
      <div
        className={className}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 4,
          maxWidth: '100%',
          ...buttonProps?.style,
        }}
      >
        <select
          className={input}
          ref={node => {
            selectRef.current = node;
            if (typeof forwardedRef === 'function') {
              forwardedRef(node);
            } else if (forwardedRef) {
              forwardedRef.current = node;
            }
          }}
          aria-label={ariaLabel ?? t(labels.selectDate)}
          autoFocus={autoFocus}
          disabled={disabled ?? isDisabled}
          name={name}
          onBlur={onBlur}
          onChange={event => handleChange(event.target.value)}
          style={{ width: 'auto', maxWidth: '100%', minWidth: 0, textOverflow: 'ellipsis' }}
          value={selectedValue ?? ''}
        >
          {!selectedValue && <option value="">{placeholder ?? t(labels.selectDate)}</option>}
          {renderDateLabel && <option value={selectedValue}>{renderDateLabel}</option>}
          <optgroup label={t(labels.recentRanges)}>
            {recentOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
          <optgroup label={t(labels.calendarRanges)}>
            {calendarOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
          <optgroup label={t(labels.advancedRanges)}>
            {advancedOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
        </select>
        {!isExtendedSelected && (
          <Button
            variant="secondary"
            fill="text"
            size="sm"
            style={{ flexShrink: 0 }}
            aria-expanded={showMore}
            disabled={disabled ?? isDisabled}
            onClick={() => setShowMore(previous => !previous)}
          >
            {t(showMore ? labels.fewerRanges : labels.moreRanges)}
          </Button>
        )}
      </div>
      <DialogButton isOpen={showPicker} onOpenChange={setShowPicker} title={t(labels.customRange)}>
        {({ close }) => (
          <DatePickerForm
            startDate={startDate}
            endDate={endDate}
            minDate={new Date(2000, 0, 1)}
            maxDate={getMaxSelectableDate()}
            onChange={nextValue => {
              close();
              handlePickerChange(nextValue);
            }}
            onClose={close}
          />
        )}
      </DialogButton>
    </>
  );
});
