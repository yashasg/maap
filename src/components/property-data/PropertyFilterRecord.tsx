'use client';
import type { SelectableValue } from '@grafana/data';
import {
  Button,
  Field,
  getInputStyles,
  Input,
  Modal,
  Select,
  Spinner,
  Stack,
  useTheme2,
} from '@grafana/ui';
import { format, isValid, parseISO } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { DateDisplay } from '@/components/common/DateDisplay';
import { Empty } from '@/components/common/Empty';
import { MultiSelect } from '@/components/common/MultiSelect';
import { useMessages, usePropertyValuesQuery } from '@/components/hooks';
import type { PropertyDataSource } from '@/components/hooks/queries/usePropertyFieldsQuery';
import { X } from '@/components/icons';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import { getMaxSelectableDate } from '@/lib/date';
import type { Operator, PropertyFilter } from '@/lib/types';

const STRING_OPERATORS: Operator[] = [
  OPERATORS.equals,
  OPERATORS.notEquals,
  OPERATORS.contains,
  OPERATORS.doesNotContain,
  OPERATORS.regex,
  OPERATORS.notRegex,
];
const NUMERIC_OPERATORS: Operator[] = [
  OPERATORS.equals,
  OPERATORS.notEquals,
  OPERATORS.greaterThan,
  OPERATORS.lessThan,
  OPERATORS.greaterThanEquals,
  OPERATORS.lessThanEquals,
];
const BOOLEAN_OPERATORS: Operator[] = [OPERATORS.equals, OPERATORS.notEquals];
const DATE_OPERATORS: Operator[] = [OPERATORS.before, OPERATORS.after];
const ARRAY_OPERATORS: Operator[] = [OPERATORS.contains, OPERATORS.doesNotContain];
const MULTI_OPERATORS: Operator[] = [OPERATORS.equals, OPERATORS.notEquals];
const FREE_TEXT_OPERATORS: Operator[] = [
  OPERATORS.contains,
  OPERATORS.doesNotContain,
  OPERATORS.regex,
  OPERATORS.notRegex,
];

export function PropertyFilterRecord({
  source,
  websiteId,
  eventName,
  filter,
  filters,
  onChange,
  onRemove,
}: {
  source: PropertyDataSource;
  websiteId: string;
  eventName?: string;
  filter: PropertyFilter;
  filters: PropertyFilter[];
  onChange: (filter: PropertyFilter) => void;
  onRemove: () => void;
}) {
  const { t, labels, messages } = useMessages();
  const [search, setSearch] = useState('');

  const isNumeric = filter.dataType === DATA_TYPE.number;
  const isBoolean = filter.dataType === DATA_TYPE.boolean;
  const isDate = filter.dataType === DATA_TYPE.date;
  const isArray = filter.dataType === DATA_TYPE.array;
  const operators = isNumeric
    ? NUMERIC_OPERATORS
    : isBoolean
      ? BOOLEAN_OPERATORS
      : isDate
        ? DATE_OPERATORS
        : isArray
          ? ARRAY_OPERATORS
          : STRING_OPERATORS;
  const isFreeText = !isArray && FREE_TEXT_OPERATORS.includes(filter.operator);

  const { data, isLoading } = usePropertyValuesQuery(
    source,
    websiteId,
    filter.propertyName,
    filter.dataType,
    filters.filter(f => f !== filter),
    eventName,
    { enabled: !isNumeric && !isBoolean && !isDate && !isFreeText },
  );

  const values = (data as Array<{ value: string }> | undefined)?.map(d => d.value) ?? [];
  const filteredValues = search
    ? values.filter(v => v.toLowerCase().includes(search.toLowerCase()))
    : values;
  const selected = filter.value ? filter.value.split(',').filter(Boolean) : [];

  const operatorLabel = (op: Operator) => {
    switch (op) {
      case OPERATORS.equals:
        return t(labels.is);
      case OPERATORS.notEquals:
        return t(labels.isNot);
      case OPERATORS.contains:
        return t(labels.contains);
      case OPERATORS.doesNotContain:
        return t(labels.doesNotContain);
      case OPERATORS.regex:
        return t(labels.regexMatch);
      case OPERATORS.notRegex:
        return t(labels.regexNotMatch);
      case OPERATORS.greaterThan:
        return t(labels.greaterThan);
      case OPERATORS.lessThan:
        return t(labels.lessThan);
      case OPERATORS.greaterThanEquals:
        return t(labels.greaterThanEquals);
      case OPERATORS.lessThanEquals:
        return t(labels.lessThanEquals);
      case OPERATORS.before:
        return t(labels.before);
      case OPERATORS.after:
        return t(labels.after);
      default:
        return op;
    }
  };

  const handleOperatorChange = (op?: Operator) => {
    if (!op) return;

    const wasMulti = MULTI_OPERATORS.includes(filter.operator);
    const isMulti = MULTI_OPERATORS.includes(op);
    onChange({
      ...filter,
      operator: op,
      value: wasMulti === isMulti ? filter.value : '',
    });
  };

  return (
    <Field label={filter.propertyName} noMargin>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto',
          gap: 8,
          alignItems: 'start',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
            gap: 8,
            minWidth: 0,
          }}
        >
          <Select<Operator>
            aria-label={`${filter.propertyName} operator`}
            value={filter.operator}
            options={operators.map(op => ({ label: operatorLabel(op), value: op }))}
            onChange={(option: SelectableValue<Operator>) => handleOperatorChange(option.value)}
          />
          {isBoolean ? (
            <Select<string>
              aria-label={`${filter.propertyName} value`}
              value={filter.value || 'true'}
              options={[
                { label: t(labels.true), value: 'true' },
                { label: t(labels.false), value: 'false' },
              ]}
              onChange={(option: SelectableValue<string>) =>
                onChange({ ...filter, value: option.value ?? '' })
              }
            />
          ) : isDate ? (
            <DateValuePicker
              label={filter.propertyName}
              value={filter.value}
              onChange={value => onChange({ ...filter, value })}
            />
          ) : isArray ? (
            <ComboBox
              aria-label={filter.propertyName}
              items={filteredValues}
              inputValue={filter.value}
              className="w-full"
              onInputValueChange={(v: string) => {
                setSearch(v);
                onChange({ ...filter, value: v });
              }}
              renderEmptyState={() =>
                isLoading ? <Spinner /> : <Empty message={t(messages.noResultsFound)} />
              }
            />
          ) : isNumeric || isFreeText ? (
            <Input
              aria-label={`${filter.propertyName} value`}
              value={filter.value}
              onChange={event => onChange({ ...filter, value: event.currentTarget.value })}
              inputMode={isNumeric ? 'numeric' : 'text'}
            />
          ) : (
            <MultiSelect
              label={filter.propertyName}
              items={filteredValues}
              value={selected}
              onChange={vals => onChange({ ...filter, value: vals.join(',') })}
              searchValue={search}
              onSearch={setSearch}
              renderEmptyState={() =>
                isLoading ? <Spinner /> : <Empty message={t(messages.noResultsFound)} />
              }
            />
          )}
        </div>
        <Button
          variant="secondary"
          fill="text"
          aria-label={`${t(labels.remove)} ${filter.propertyName}`}
          onClick={onRemove}
        >
          <X size={16} aria-hidden />
        </Button>
      </div>
    </Field>
  );
}

function DateValuePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t, labels } = useMessages();
  const [showPicker, setShowPicker] = useState(false);
  const [draftValue, setDraftValue] = useState(value);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const input = getInputStyles({ theme: useTheme2() }).input;
  const selectedDate = parseLocalDate(value);
  const minDate = '2000-01-01';
  const maxDate = format(getMaxSelectableDate(), 'yyyy-MM-dd');
  const invalid =
    !!draftValue && (!parseLocalDate(draftValue) || draftValue < minDate || draftValue > maxDate);

  useEffect(() => {
    if (!showPicker && restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus();
    }
  }, [showPicker]);

  const close = () => setShowPicker(false);
  const open = () => {
    setDraftValue(value);
    restoreFocus.current = true;
    setShowPicker(true);
  };

  return (
    <>
      <Button
        ref={trigger}
        aria-label={`${label} date`}
        variant="secondary"
        fullWidth
        onClick={open}
      >
        {selectedDate ? (
          <DateDisplay startDate={selectedDate} endDate={selectedDate} />
        ) : (
          t(labels.selectDate)
        )}
      </Button>
      {showPicker && (
        <Modal title={label} isOpen onDismiss={close}>
          <Stack direction="column" gap={2}>
            <Field label={t(labels.date)} noMargin>
              <input
                autoFocus
                aria-label={t(labels.date)}
                className={input}
                type="date"
                min={minDate}
                max={maxDate}
                value={draftValue}
                onChange={event => setDraftValue(event.currentTarget.value)}
              />
            </Field>
            <Stack justifyContent="flex-end">
              <Button
                type="button"
                variant="secondary"
                fill="text"
                onClick={() => setDraftValue('')}
              >
                Clear
              </Button>
              <Button type="button" variant="secondary" onClick={close}>
                {t(labels.cancel)}
              </Button>
              <Button
                type="button"
                disabled={invalid}
                onClick={() => {
                  onChange(draftValue);
                  close();
                }}
              >
                {t(labels.apply)}
              </Button>
            </Stack>
          </Stack>
        </Modal>
      )}
    </>
  );
}

function parseLocalDate(value?: string) {
  const date = parseISO(value ?? '');

  return isValid(date) ? date : undefined;
}
