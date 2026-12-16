'use client';
import { Stack, useTheme2 } from '@grafana/ui';
import { useState } from 'react';
import { SessionModal } from '@/app/(main)/websites/[websiteId]/sessions/SessionModal';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { Panel } from '@/components/common/Panel';
import { ReportTabs } from '@/components/common/ReportTabs';
import { useMessages } from '@/components/hooks';
import { EventsChart } from '@/components/metrics/EventsChart';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { setItem } from '@/lib/storage';
import { EventsDataTable } from './EventsDataTable';
import { EventsMetricsBar } from './EventsMetricsBar';
import { EVENTS_TAB_KEY, eventTabs, getEventsTab } from './eventTabs';

const EventProperties = eventTabs.properties;

export function EventsPage({ websiteId }) {
  const theme = useTheme2();
  const [tab, setTab] = useState<string>(getEventsTab);
  const { t, labels } = useMessages();

  const handleSelect = (value: string) => {
    setItem(EVENTS_TAB_KEY, value);
    setTab(value);
  };

  return (
    <Stack direction="column" gap={1.5}>
      <WebsiteControls websiteId={websiteId} />
      <EventsMetricsBar websiteId={websiteId} />
      <Panel minWidth="0" width="100%" style={{ overflow: 'hidden' }}>
        <ReportTabs
          aria-label={t(labels.events)}
          value={tab}
          onChange={handleSelect}
          items={[
            {
              id: 'chart',
              label: t(labels.chart),
              content: (
                <Stack direction="column" gap={3}>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      paddingBottom: 24,
                      borderBottom: `1px solid ${theme.colors.border.weak}`,
                    }}
                  >
                    <EventsChart websiteId={websiteId} limit={50} allowBarDrill={true} />
                  </div>
                  <MetricsTable
                    websiteId={websiteId}
                    type="event"
                    title={t(labels.event)}
                    metric={t(labels.count)}
                    limit={50}
                  />
                </Stack>
              ),
            },
            {
              id: 'activity',
              label: t(labels.activity),
              content: <EventsDataTable websiteId={websiteId} />,
            },
            {
              id: 'properties',
              label: t(labels.properties),
              content: <EventProperties websiteId={websiteId} />,
            },
          ]}
        />
      </Panel>
      <SessionModal websiteId={websiteId} />
    </Stack>
  );
}
