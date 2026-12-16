'use client';
import { Button, Stack, Tag } from '@grafana/ui';
import { useMessages } from '@/components/hooks';
import { X } from '@/components/icons';
import { OPERATORS } from '@/lib/constants';
import type { PropertyFilter } from '@/lib/types';

export function PropertyFilterBar({
  filters,
  onChange,
}: {
  filters: PropertyFilter[];
  onChange: (filters: PropertyFilter[]) => void;
}) {
  const { t, labels } = useMessages();

  if (!filters.length) return null;

  const operatorLabel = (op: string) => {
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

  return (
    <Stack gap={1} alignItems="center" justifyContent="space-between" wrap>
      <Stack alignItems="center" gap={1} wrap>
        {filters.map((filter, index) => (
          <FilterPill
            key={`${filter.propertyName}-${index}`}
            label={filter.propertyName}
            operator={operatorLabel(filter.operator)}
            value={filter.value}
            onRemove={() => onChange(filters.filter((_, i) => i !== index))}
          />
        ))}
      </Stack>
      <Button
        variant="secondary"
        fill="text"
        aria-label={t(labels.clearAll)}
        tooltip={t(labels.clearAll)}
        onClick={() => onChange([])}
      >
        <X size={16} aria-hidden />
      </Button>
    </Stack>
  );
}

function FilterPill({
  label,
  operator,
  value,
  onRemove,
}: {
  label: string;
  operator: string;
  value: string;
  onRemove: () => void;
}) {
  const name = `${label} ${operator} ${value}`;

  return (
    <Tag
      name={name}
      title={name}
      onRemove={onRemove}
      style={{ maxWidth: 'min(500px, calc(100vw - 10rem))' }}
    />
  );
}
