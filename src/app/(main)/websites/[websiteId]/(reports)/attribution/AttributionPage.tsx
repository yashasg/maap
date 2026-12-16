'use client';
import { Combobox, Field, Grid, Stack } from '@grafana/ui';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { Empty } from '@/components/common/Empty';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { WebsiteValueComboBox } from '@/components/input/WebsiteValueComboBox';
import { Attribution } from './Attribution';

export function AttributionPage({ websiteId }: { websiteId: string }) {
  const [model, setModel] = useState('first-click');
  const [type, setType] = useState('path');
  const [step, setStep] = useState('');
  const { t, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });
  const handleTypeChange = (value: string) => {
    setType(value);
    setStep('');
  };

  return (
    <Stack direction="column" gap={3}>
      <WebsiteControls websiteId={websiteId} />
      <Grid columns={{ xs: 1, md: 3 }} gap={1.5}>
        <Field noMargin label={t(labels.model)}>
          <Combobox
            value={model}
            options={[
              { value: 'first-click', label: t(labels.firstClick) },
              { value: 'last-click', label: t(labels.lastClick) },
            ]}
            onChange={({ value }) => setModel(value)}
          />
        </Field>
        <Field noMargin label={t(labels.type)}>
          <Combobox
            value={type}
            options={[
              { value: 'path', label: t(labels.viewedPage) },
              { value: 'event', label: t(labels.triggeredEvent) },
            ]}
            onChange={({ value }) => handleTypeChange(value)}
          />
        </Field>
        <Stack direction="column" gap={0}>
          <WebsiteValueComboBox
            label={t(labels.conversionStep)}
            websiteId={websiteId}
            type={type}
            startDate={startDate}
            endDate={endDate}
            value={step}
            onChange={setStep}
          />
        </Stack>
      </Grid>
      {step ? (
        <Attribution
          websiteId={websiteId}
          startDate={startDate}
          endDate={endDate}
          model={model}
          type={type}
          step={step}
        />
      ) : (
        <Empty />
      )}
    </Stack>
  );
}
