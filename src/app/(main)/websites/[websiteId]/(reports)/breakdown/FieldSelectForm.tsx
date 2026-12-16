import { Button, Checkbox, Grid, Stack } from '@grafana/ui';
import { useState } from 'react';
import { type FieldGroup, useFields, useMessages } from '@/components/hooks';

export function FieldSelectForm({
  selectedFields = [],
  onChange,
  onClose,
}: {
  selectedFields?: string[];
  onChange: (values: string[]) => void;
  onClose?: () => void;
}) {
  const [selected, setSelected] = useState(selectedFields);
  const { t, labels } = useMessages();
  const { fields, groupLabels } = useFields();

  const handleApply = () => {
    onChange?.(selected);
    onClose?.();
  };

  const groupedFields = fields
    .filter(field => field.name !== 'event')
    .reduce(
      (acc, field) => {
        const group = field.group;
        if (!acc[group]) {
          acc[group] = [];
        }
        acc[group].push(field);
        return acc;
      },
      {} as Record<FieldGroup, typeof fields>,
    );

  return (
    <Stack direction="column" gap={3}>
      <div style={{ display: 'grid', gap: 12, overflowY: 'auto', maxHeight: 400 }}>
        {groupLabels.map(({ key: groupKey, label }) => {
          const groupFields = groupedFields[groupKey];
          return (
            <fieldset key={groupKey} style={{ display: 'grid', gap: 8 }}>
              <legend>{label}</legend>
              {groupFields.map(field => (
                <Checkbox
                  key={field.name}
                  label={field.filterLabel}
                  value={selected.includes(field.name)}
                  onChange={e =>
                    setSelected(
                      e.currentTarget.checked
                        ? [...selected, field.name]
                        : selected.filter(name => name !== field.name),
                    )
                  }
                />
              ))}
            </fieldset>
          );
        })}
      </div>
      <Grid columns={2} gap={1.5}>
        <Button variant="secondary" onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleApply} variant="primary">
          {t(labels.apply)}
        </Button>
      </Grid>
    </Stack>
  );
}
