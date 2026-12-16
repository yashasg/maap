import { RadioButtonGroup } from '@grafana/ui';

export interface FilterButtonsProps {
  items: { id: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
}

export function FilterButtons({ items, value, onChange }: FilterButtonsProps) {
  return (
    <RadioButtonGroup
      value={value}
      options={items.map(({ id, label }) => ({ label, value: id }))}
      onChange={nextValue => onChange?.(nextValue)}
    />
  );
}
