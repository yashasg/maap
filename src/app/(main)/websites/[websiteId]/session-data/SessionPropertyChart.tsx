'use client';

import { Box, Stack, Text, useTheme2 } from '@grafana/ui';
import { useMemo } from 'react';
import { DistributionBarChart } from '@/components/charts/DistributionBarChart';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { RecordsTable } from '@/components/common/RecordsTable';
import { useMessages, useMobile, useSessionDataActivityStatsQuery } from '@/components/hooks';
import { getSeriesColors } from '@/lib/colors';
import { formatLongNumber } from '@/lib/format';
import type { PropertyFilter, PropertyLeaderboardRow } from '@/lib/types';

export function SessionPropertyChart({
  websiteId,
  propertyName,
  propertyFilters = [],
}: {
  websiteId: string;
  propertyName: string;
  propertyFilters?: PropertyFilter[];
}) {
  const statsQuery = useSessionDataActivityStatsQuery(websiteId, propertyName, propertyFilters);
  const rows: PropertyLeaderboardRow[] = statsQuery.data ?? [];
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const seriesColors = getSeriesColors(useTheme2());
  const activeTable = useMemo(() => rows.filter(row => row.activity > 0).slice(0, 10), [rows]);
  const chartData = useMemo(
    () =>
      activeTable.map(row => ({
        label: row.label,
        values: {
          sessions: row.sessions,
          visits: row.visits,
          views: row.views,
          events: row.events,
        },
      })),
    [activeTable],
  );

  return (
    <LoadingPanel isLoading={statsQuery.isLoading} error={statsQuery.error} minHeight="300px">
      <Stack direction="column" gap={3}>
        <Stack direction="column" gap={0} minHeight="320px">
          {chartData.length ? (
            <Stack direction="column" gap={1.5}>
              <Text weight="bold">{t(labels.activityByProperty)}</Text>
              <DistributionBarChart
                labels={chartData.map(row => row.label)}
                datasets={[
                  {
                    label: t(labels.visitors),
                    values: chartData.map(row => row.values.sessions),
                    backgroundColor: seriesColors[0],
                  },
                  {
                    label: t(labels.visits),
                    values: chartData.map(row => row.values.visits),
                    backgroundColor: seriesColors[1],
                  },
                  {
                    label: t(labels.views),
                    values: chartData.map(row => row.values.views),
                    backgroundColor: seriesColors[2],
                  },
                  {
                    label: t(labels.events),
                    values: chartData.map(row => row.values.events),
                    backgroundColor: seriesColors[3],
                  },
                ]}
                stacked={true}
              />
            </Stack>
          ) : (
            <Empty />
          )}
        </Stack>
        <Stack direction="column" gap={0}>
          <div style={{ display: 'grid', padding: 8, alignItems: 'start' }}>
            <Box display="flex" direction="column" gap={1.5} padding={1}>
              {activeTable.length === 0 ? (
                <Empty />
              ) : isPhone ? (
                <Stack direction="column" gap={0} minWidth="0" width="100%">
                  <RecordsTable
                    data={activeTable}
                    style={{ width: '100%' }}
                    columns={[
                      {
                        id: 'label',
                        label: propertyName,
                        width: '1fr',
                        align: 'start',
                        render: row => (
                          <div
                            style={{
                              display: 'flex',
                              minWidth: '0',
                              width: '100%',
                              overflow: 'hidden',
                            }}
                          >
                            <span
                              style={{
                                display: 'flex',
                                minWidth: 0,
                                maxWidth: '100%',
                                width: '100%',
                              }}
                            >
                              <Text truncate>{row.label}</Text>
                            </span>
                          </div>
                        ),
                      },
                    ]}
                  />
                </Stack>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: '0',
                    overflow: 'auto',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: '700px' }}>
                    <RecordsTable
                      data={activeTable}
                      columns={[
                        {
                          id: 'label',
                          label: propertyName,
                          width: 'minmax(220px, 2fr)',
                          align: 'start',
                          render: row => (
                            <div style={{ display: 'flex', overflow: 'hidden' }}>
                              <span style={{ display: 'flex', minWidth: 0, maxWidth: '320px' }}>
                                <Text truncate>{row.label}</Text>
                              </span>
                            </div>
                          ),
                        },
                        {
                          id: 'sessions',
                          label: t(labels.visitors),
                          align: 'end',
                          width: '90px',
                          render: row => formatLongNumber(row.sessions),
                        },
                        {
                          id: 'visits',
                          label: t(labels.visits),
                          align: 'end',
                          width: '90px',
                          render: row => formatLongNumber(row.visits),
                        },
                        {
                          id: 'views',
                          label: t(labels.views),
                          align: 'end',
                          width: '90px',
                          render: row => formatLongNumber(row.views),
                        },
                        {
                          id: 'events',
                          label: t(labels.events),
                          align: 'end',
                          width: '90px',
                          render: row => formatLongNumber(row.events),
                        },
                      ]}
                    />
                  </div>
                </div>
              )}
            </Box>
          </div>
        </Stack>
      </Stack>
    </LoadingPanel>
  );
}
