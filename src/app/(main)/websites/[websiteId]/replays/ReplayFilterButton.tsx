'use client';
import { Button, Field, Input, Stack, Text } from '@grafana/ui';
import { useState } from 'react';
import { useMessages, useNavigation } from '@/components/hooks';
import { ListFilter } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';

const DEFAULT_MIN_DURATION = '5';

function getMinDurationValue(value: unknown) {
  if (value === '0') {
    return '';
  }

  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return DEFAULT_MIN_DURATION;
  }

  return Number(value) > 0 ? value : DEFAULT_MIN_DURATION;
}

function ReplayFilterForm({ minDuration, onClose }: { minDuration: string; onClose?: () => void }) {
  const { t, labels, messages } = useMessages();
  const { router, updateParams } = useNavigation();
  const [value, setValue] = useState(minDuration);

  const handleChange = (nextValue: string) => {
    if (/^\d*$/.test(nextValue)) {
      setValue(nextValue);
    }
  };

  const handleReset = () => {
    setValue(DEFAULT_MIN_DURATION);
  };

  const handleApply = () => {
    const nextValue = value ? Number(value) : 0;

    router.push(
      updateParams({
        minDuration: nextValue > 0 ? nextValue : 0,
        page: 1,
      }),
    );

    onClose?.();
  };

  return (
    <Stack direction="column" gap={2} width="min(320px, 100%)">
      <Stack direction="column">
        <Text color="secondary">{t(messages.replayMinDurationDescription)}</Text>
        <Field label={t(labels.minDurationSeconds)} noMargin>
          <Input
            value={value}
            onChange={e => handleChange(e.currentTarget.value)}
            autoFocus
            autoComplete="off"
            inputMode="numeric"
            placeholder="10"
          />
        </Field>
      </Stack>
      <Stack gap={1.5} alignItems="center" justifyContent="space-between">
        <Button variant="secondary" onClick={handleReset}>
          {t(labels.reset)}
        </Button>
        <Stack gap={1.5} alignItems="center" justifyContent="flex-end">
          <Button variant="secondary" onClick={onClose}>
            {t(labels.cancel)}
          </Button>
          <Button variant="primary" onClick={handleApply}>
            {t(labels.apply)}
          </Button>
        </Stack>
      </Stack>
    </Stack>
  );
}

export function ReplayFilterButton() {
  const { t, labels } = useMessages();
  const { query } = useNavigation();
  const minDuration = getMinDurationValue(query.minDuration);
  const title = `${t(labels.replay)} ${t(labels.filter)}`;
  const label = minDuration ? `${title} (${minDuration}s+)` : title;

  return (
    <DialogButton icon={<ListFilter />} label={label} title={title} variant="outline">
      {({ close }) => <ReplayFilterForm minDuration={minDuration} onClose={close} />}
    </DialogButton>
  );
}
