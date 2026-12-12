import {
  Dialog,
  ListItem,
  ListSection,
  ListSeparator,
  Modal,
  Select,
  type SelectProps,
} from '@umami/react-zen';
import { type Key, useState } from 'react';
import { ControlledDialog } from '@/components/common/ControlledDialog';
import { DateDisplay } from '@/components/common/DateDisplay';
import { useMessages, useMobile } from '@/components/hooks';
import { ChevronDown } from '@/components/icons';
import { DatePickerForm } from '@/components/metrics/DatePickerForm';
import { getMaxSelectableDate, parseDateRange } from '@/lib/date';

export interface DateFilterProps extends Omit<SelectProps, 'value' | 'onChange'> {
  value?: string;
  onChange?: (value: string) => void;
  showAllTime?: boolean;
  renderDate?: boolean;
  placement?: any;
}

const EXTENDED_VALUES = new Set(['6month', '12month', 'all']);

export function DateFilter({
  value,
  onChange,
  showAllTime,
  renderDate,
  placement = 'bottom',
  ...props
}: DateFilterProps) {
  const { t, labels } = useMessages();
  const [showPicker, setShowPicker] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const { startDate, endDate } = parseDateRange(value) || {};
  const { isMobile } = useMobile();

  const selectedValue = value?.endsWith(':all') ? 'all' : value;
  const isExtendedSelected = Boolean(selectedValue && EXTENDED_VALUES.has(selectedValue));
  const showExtended = showMore || isExtendedSelected;

  const recentOptions = [
    { label: t(labels.today), value: '0day' },
    { label: t(labels.lastHours, { x: '24' }), value: '24hour' },
    { label: t(labels.lastDays, { x: '7' }), value: '7day' },
    { label: t(labels.lastDays, { x: '30' }), value: '30day' },
    { label: t(labels.lastDays, { x: '90' }), value: '90day' },
  ];

  const calendarOptions = [
    { label: t(labels.thisWeek), value: '0week' },
    { label: t(labels.thisMonth), value: '0month' },
    { label: t(labels.thisYear), value: '0year' },
  ];

  const extendedOptions = [
    { label: t(labels.lastMonths, { x: '6' }), value: '6month' },
    { label: t(labels.lastMonths, { x: '12' }), value: '12month' },
    ...(showAllTime ? [{ label: t(labels.allTime), value: 'all' }] : []),
  ];

  const handleChange = (value: Key) => {
    if (value === 'custom') {
      setShowPicker(true);
      return;
    }
    onChange?.(value.toString());
  };

  const handlePickerChange = (value: string) => {
    setShowPicker(false);
    onChange?.(value.toString());
  };

  const renderValue = ({ defaultChildren }) => {
    return (value?.startsWith('range') || renderDate) && startDate && endDate ? (
      <DateDisplay startDate={startDate} endDate={endDate} />
    ) : (
      defaultChildren
    );
  };

  const [side, align] = String(placement).split(' ');

  return (
    <>
      <Select
        {...props}
        value={selectedValue}
        placeholder={t(labels.selectDate)}
        onChange={handleChange}
        renderValue={renderValue}
        popoverProps={{
          side: side as any,
          align: (align === 'top' ? 'start' : align === 'bottom' ? 'end' : align) as any,
          style: isMobile
            ? {
                // Base UI's positioned wrapper contains React Zen's fullscreen popup.
                position: 'fixed',
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                width: '100vw',
                height: '100dvh',
                transform: 'none',
              }
            : { minWidth: 220 },
        }}
        isFullscreen={isMobile}
      >
        <ListSection title="Recent" className="[&:not(:last-child)]:mb-2">
          {recentOptions.map(option => (
            <ListItem key={option.value} id={option.value}>
              {option.label}
            </ListItem>
          ))}
        </ListSection>
        <ListSeparator />
        <ListSection title="Calendar" className="[&:not(:last-child)]:mb-2">
          {calendarOptions.map(option => (
            <ListItem key={option.value} id={option.value}>
              {option.label}
            </ListItem>
          ))}
        </ListSection>
        <ListSeparator />
        <ListSection title="Advanced" className="[&:not(:last-child)]:mb-2">
          {showExtended &&
            extendedOptions.map(option => (
              <ListItem key={option.value} id={option.value}>
                {option.label}
              </ListItem>
            ))}
          <ListItem id="custom">{t(labels.customRange)}</ListItem>
          {!isExtendedSelected && (
            <button
              type="button"
              aria-expanded={showMore}
              onClick={event => {
                event.preventDefault();
                event.stopPropagation();
                setShowMore(prev => !prev);
              }}
              className="mt-1 flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs font-medium text-[var(--zen-fg-muted)] hover:bg-[var(--zen-surface-sunken)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--zen-focus-ring,var(--zen-primary))]"
            >
              <span>{showMore ? 'Fewer ranges' : 'More ranges'}</span>
              <ChevronDown
                size={14}
                aria-hidden
                style={{
                  transform: showMore ? 'rotate(180deg)' : undefined,
                  transition: 'transform 150ms ease',
                }}
              />
            </button>
          )}
        </ListSection>
      </Select>
      {showPicker && (
        <ControlledDialog>
          <Modal isOpen={true}>
            <Dialog aria-label={t(labels.customRange)}>
              <DatePickerForm
                startDate={startDate}
                endDate={endDate}
                minDate={new Date(2000, 0, 1)}
                maxDate={getMaxSelectableDate()}
                onChange={handlePickerChange}
                onClose={() => setShowPicker(false)}
              />
            </Dialog>
          </Modal>
        </ControlledDialog>
      )}
    </>
  );
}
