import { RadioButtonGroup } from '@grafana/ui';

export interface FilterButtonsProps {
  className?: string;
  items: { id: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
}

export function FilterButtons({ className, items, value, onChange }: FilterButtonsProps) {
  return (
    <RadioButtonGroup
      className={className}
      value={value}
      options={items.map(({ id, label }) => ({ label, value: id }))}
      onChange={nextValue => onChange?.(nextValue)}
    />
  );
}
