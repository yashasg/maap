'use client';
import { Stack } from '@grafana/ui';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { Panel } from '@/components/common/Panel';
import { ReportTabs } from '@/components/common/ReportTabs';
import { useMessages } from '@/components/hooks';
import { getItem, setItem } from '@/lib/storage';
import { SessionModal } from './SessionModal';
import { SessionProperties } from './SessionProperties';
import { SessionsDataTable } from './SessionsDataTable';

const KEY_NAME = 'umami.sessions.tab';

export function SessionsPage({ websiteId }) {
  const { t, labels } = useMessages();

  return (
    <Stack direction="column" gap={1.5}>
      <WebsiteControls websiteId={websiteId} />
      <SessionModal websiteId={websiteId} />
      <Panel minWidth="0" width="100%" style={{ overflow: 'hidden' }}>
        <ReportTabs
          aria-label={t(labels.sessions)}
          defaultValue={getItem(KEY_NAME)}
          onChange={value => setItem(KEY_NAME, value)}
          items={[
            {
              id: 'activity',
              label: t(labels.activity),
              content: <SessionsDataTable websiteId={websiteId} />,
            },
            {
              id: 'properties',
              label: t(labels.properties),
              content: <SessionProperties websiteId={websiteId} />,
            },
          ]}
        />
      </Panel>
    </Stack>
  );
}
