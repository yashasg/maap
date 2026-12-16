'use client';
import { Button, Stack } from '@grafana/ui';
import { type Key, useState } from 'react';
import { SessionModal } from '@/app/(main)/websites/[websiteId]/sessions/SessionModal';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { PageLoading } from '@/app/PageLoading';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { Panel } from '@/components/common/Panel';
import { ReportTabs } from '@/components/common/ReportTabs';
import { useMessages, useSubscription, useWebsite } from '@/components/hooks';
import { Video } from '@/components/icons';
import { getItem, setItem } from '@/lib/storage';
import type { ReplaySource } from '@/store/replays';
import { ReplayModal } from './ReplayModal';
import { ReplaysDataTable } from './ReplaysDataTable';
import { SavedReplaysDataTable } from './SavedReplaysDataTable';

const KEY_NAME = 'umami.replays.tab';

export function ReplaysPage({ websiteId }: { websiteId: string }) {
  const [tab, setTab] = useState<ReplaySource>(() =>
    getItem(KEY_NAME) === 'saved' ? 'saved' : 'replays',
  );
  const website = useWebsite();
  const { t, labels, messages } = useMessages();
  const { hasFeature, cloudMode, isLoading } = useSubscription(website?.teamId);

  const handleSelect = (value: Key) => {
    const source: ReplaySource = value === 'saved' ? 'saved' : 'replays';
    setItem(KEY_NAME, source);
    setTab(source);
  };

  if (isLoading) {
    return <PageLoading />;
  }

  if (cloudMode && !hasFeature('replays')) {
    return (
      <Stack direction="column" gap={1.5}>
        <Panel>
          <EmptyPlaceholder
            icon={<Video />}
            title={t(messages.upgradeRequired, { plan: 'Business' })}
            description="Watch real user sessions to see exactly how visitors interact with your site."
          >
            <Button
              variant="primary"
              onClick={() => window.open(`${process.env.cloudUrl}/settings/billing`, '_blank')}
            >
              {t(labels.upgrade)}
            </Button>
          </EmptyPlaceholder>
        </Panel>
      </Stack>
    );
  }

  return (
    <Stack direction="column" gap={1.5}>
      <WebsiteControls websiteId={websiteId} />
      <Panel>
        <ReportTabs
          aria-label={t(labels.replays)}
          value={tab}
          onChange={handleSelect}
          items={[
            {
              id: 'replays',
              label: t(labels.replays),
              content: <ReplaysDataTable websiteId={websiteId} />,
            },
            {
              id: 'saved',
              label: t(labels.saved),
              content: <SavedReplaysDataTable websiteId={websiteId} />,
            },
          ]}
        />
      </Panel>
      <SessionModal websiteId={websiteId} />
      <ReplayModal websiteId={websiteId} replaySource={tab} />
    </Stack>
  );
}
