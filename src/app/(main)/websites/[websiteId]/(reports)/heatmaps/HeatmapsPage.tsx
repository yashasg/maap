'use client';
import { Box, Button, Input, Stack } from '@grafana/ui';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { PageLoading } from '@/app/PageLoading';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { Panel } from '@/components/common/Panel';
import { useMessages, useMobile, useSubscription, useWebsite } from '@/components/hooks';
import { Flame } from '@/components/icons';
import { FilterButtons } from '@/components/input/FilterButtons';
import type { HeatmapMode } from '@/queries/sql';
import { Heatmap } from './Heatmap';

export function HeatmapsPage({ websiteId }: { websiteId: string }) {
  const [urlPathByMode, setUrlPathByMode] = useState<Record<HeatmapMode, string>>({
    click: '',
    scroll: '',
  });
  const [mode, setMode] = useState<HeatmapMode>('click');
  const [search, setSearch] = useState('');
  const { isPhone } = useMobile();
  const website = useWebsite();
  const { t, labels, messages } = useMessages();
  const { hasFeature, cloudMode, isLoading } = useSubscription(website?.teamId);

  const buttons = [
    { id: 'click', label: 'Clicks' },
    { id: 'scroll', label: 'Scroll' },
  ];

  if (isLoading) {
    return <PageLoading />;
  }

  if (cloudMode && !hasFeature('replays')) {
    return (
      <Stack direction="column" gap={1.5}>
        <Panel>
          <EmptyPlaceholder
            icon={<Flame />}
            title={t(messages.upgradeRequired, { plan: 'Business' })}
            description="View click and scroll heatmaps for your pages."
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
      <Panel
        minHeight="900px"
        allowFullscreen
        minWidth="0"
        width="100%"
        style={{ overflow: 'hidden' }}
      >
        <Box display="flex" direction="column" gap={2.5} minWidth="0" width="100%" paddingTop={1}>
          <Stack direction="column" gap={2} minWidth="0" width="100%">
            {isPhone ? (
              <Stack direction="column" gap={1.5}>
                <Stack gap={0}>
                  <div style={{ width: '100%', maxWidth: '28rem' }}>
                    <Input
                      type="search"
                      aria-label="Search"
                      value={search}
                      onChange={e => setSearch(e.currentTarget.value)}
                      placeholder="Search"
                    />
                  </div>
                </Stack>
                <Stack gap={0} justifyContent="flex-end">
                  <FilterButtons
                    items={buttons}
                    value={mode}
                    onChange={value => setMode(value as HeatmapMode)}
                  />
                </Stack>
              </Stack>
            ) : (
              <Stack gap={2} alignItems="center" justifyContent="space-between">
                <div style={{ width: '100%', maxWidth: '28rem' }}>
                  <Input
                    type="search"
                    aria-label="Search"
                    value={search}
                    onChange={e => setSearch(e.currentTarget.value)}
                    placeholder="Search"
                  />
                </div>
                <FilterButtons
                  items={buttons}
                  value={mode}
                  onChange={value => setMode(value as HeatmapMode)}
                />
              </Stack>
            )}
          </Stack>

          <Heatmap
            websiteId={websiteId}
            urlPath={urlPathByMode[mode]}
            onUrlPathChange={urlPath => setUrlPathByMode(state => ({ ...state, [mode]: urlPath }))}
            mode={mode}
            search={search}
          />
        </Box>
      </Panel>
    </Stack>
  );
}
