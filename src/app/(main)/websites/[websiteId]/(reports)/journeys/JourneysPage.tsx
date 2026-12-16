'use client';
import { Combobox, Field, Grid, Stack } from '@grafana/ui';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { Panel } from '@/components/common/Panel';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { FilterButtons } from '@/components/input/FilterButtons';
import { WebsiteValueComboBox } from '@/components/input/WebsiteValueComboBox';
import { Journey } from './Journey';

const JOURNEY_STEPS = [2, 3, 4, 5, 6, 7];
const DEFAULT_STEP = 3;

export function JourneysPage({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });
  const [view, setView] = useState('all');
  const [steps, setSteps] = useState(DEFAULT_STEP);
  const [startStep, setStartStep] = useState('');
  const [endStep, setEndStep] = useState('');
  const stepType = view === 'events' ? 'event' : 'path';
  const additionalStepType = view === 'all' ? 'event' : undefined;

  const buttons = [
    {
      id: 'all',
      label: t(labels.all),
    },
    {
      id: 'views',
      label: t(labels.views),
    },
    {
      id: 'events',
      label: t(labels.events),
    },
  ];

  return (
    <Stack direction="column" gap={1.5}>
      <WebsiteControls websiteId={websiteId} />
      <Grid columns={{ xs: 1, md: 3 }} gap={1.5}>
        <Field label={t(labels.steps)} noMargin>
          <Combobox
            value={steps}
            options={JOURNEY_STEPS.map(value => ({ value, label: String(value) }))}
            onChange={({ value }) => setSteps(value)}
          />
        </Field>
        <Stack direction="column" gap={0}>
          <WebsiteValueComboBox
            label={t(labels.startStep)}
            websiteId={websiteId}
            type={stepType}
            additionalType={additionalStepType}
            startDate={startDate}
            endDate={endDate}
            value={startStep}
            onChange={setStartStep}
          />
        </Stack>
        <Stack direction="column" gap={0}>
          <WebsiteValueComboBox
            label={t(labels.endStep)}
            websiteId={websiteId}
            type={stepType}
            additionalType={additionalStepType}
            startDate={startDate}
            endDate={endDate}
            value={endStep}
            onChange={setEndStep}
          />
        </Stack>
      </Grid>
      <Stack gap={0} justifyContent="flex-end">
        <FilterButtons items={buttons} value={view} onChange={setView} />
      </Stack>
      <Panel height="900px" allowFullscreen>
        <Journey
          websiteId={websiteId}
          startDate={startDate}
          endDate={endDate}
          steps={steps}
          startStep={startStep}
          endStep={endStep}
          view={view}
        />
      </Panel>
    </Stack>
  );
}
