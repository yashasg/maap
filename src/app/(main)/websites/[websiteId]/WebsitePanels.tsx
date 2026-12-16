import { Grid, Stack, Text } from '@grafana/ui';
import { GridRow } from '@/components/common/GridRow';
import { Panel } from '@/components/common/Panel';
import { ReportTabs } from '@/components/common/ReportTabs';
import { useMessages, useMobile } from '@/components/hooks';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { WeeklyTraffic } from '@/components/metrics/WeeklyTraffic';
import { WorldMap } from '@/components/metrics/WorldMap';

export function WebsitePanels({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const tableProps = {
    websiteId,
    limit: 10,
    allowDownload: false,
    showMore: true,
    metric: t(labels.visitors),
  };
  const rowProps = { minHeight: '570px' };
  const { isMobile } = useMobile();

  return (
    <Stack direction="column" gap={3}>
      <section aria-labelledby="website-panels-plan">
        <Stack direction="column" gap={1.5}>
          <Stack direction="column" gap={0.5}>
            <Text element="h2" id="website-panels-plan" variant="h3">
              Where people go and how they arrive
            </Text>
            <span style={{ maxWidth: '70ch' }}>
              <Text variant="bodySmall" color="secondary">
                Inspect top pages and traffic sources to decide what to improve next. Counts show
                unique people (visitors).
              </Text>
            </span>
          </Stack>
          <GridRow layout="two" {...rowProps}>
            <Panel>
              <Stack direction="column" gap={0.5}>
                <Text element="h2">{t(labels.pages)}</Text>
                <Text variant="bodySmall" color="secondary">
                  Most-visited routes, entry pages, and where people leave.
                </Text>
              </Stack>
              <ReportTabs
                aria-label={t(labels.pages)}
                items={[
                  {
                    id: 'path',
                    label: t(labels.path),
                    content: <MetricsTable type="path" title={t(labels.path)} {...tableProps} />,
                  },
                  {
                    id: 'fullPath',
                    label: t(labels.url),
                    content: <MetricsTable type="fullPath" title={t(labels.url)} {...tableProps} />,
                  },
                  {
                    id: 'entry',
                    label: t(labels.entry),
                    content: <MetricsTable type="entry" title={t(labels.path)} {...tableProps} />,
                  },
                  {
                    id: 'exit',
                    label: t(labels.exit),
                    content: <MetricsTable type="exit" title={t(labels.path)} {...tableProps} />,
                  },
                ]}
              />
            </Panel>
            <Panel>
              <Stack direction="column" gap={0.5}>
                <Text element="h2">{t(labels.sources)}</Text>
                <Text variant="bodySmall" color="secondary">
                  Referrers and channels bringing people to this site.
                </Text>
              </Stack>
              <ReportTabs
                aria-label={t(labels.sources)}
                items={[
                  {
                    id: 'referrer',
                    label: t(labels.referrers),
                    content: (
                      <MetricsTable type="referrer" title={t(labels.referrer)} {...tableProps} />
                    ),
                  },
                  {
                    id: 'channel',
                    label: t(labels.channels),
                    content: (
                      <MetricsTable type="channel" title={t(labels.channel)} {...tableProps} />
                    ),
                  },
                ]}
              />
            </Panel>
          </GridRow>
        </Stack>
      </section>

      <section aria-labelledby="website-panels-build">
        <Stack direction="column" gap={1.5}>
          <Stack direction="column" gap={0.5}>
            <Text element="h2" id="website-panels-build" variant="h3">
              Devices, browsers, and locations
            </Text>
            <span style={{ maxWidth: '70ch' }}>
              <Text variant="bodySmall" color="secondary">
                Check which browsers, devices, and regions to test and support. Counts show unique
                people (visitors).
              </Text>
            </span>
          </Stack>
          <Grid gap={1.5}>
            <GridRow layout="two" {...rowProps}>
              <Panel>
                <Stack direction="column" gap={0.5}>
                  <Text element="h2">{t(labels.environment)}</Text>
                  <Text variant="bodySmall" color="secondary">
                    Browsers, operating systems, and device types.
                  </Text>
                </Stack>
                <ReportTabs
                  aria-label={t(labels.environment)}
                  items={[
                    {
                      id: 'browser',
                      label: t(labels.browsers),
                      content: (
                        <MetricsTable type="browser" title={t(labels.browser)} {...tableProps} />
                      ),
                    },
                    {
                      id: 'os',
                      label: t(labels.os),
                      content: <MetricsTable type="os" title={t(labels.os)} {...tableProps} />,
                    },
                    {
                      id: 'device',
                      label: t(labels.devices),
                      content: (
                        <MetricsTable type="device" title={t(labels.device)} {...tableProps} />
                      ),
                    },
                  ]}
                />
              </Panel>

              <Panel>
                <Stack direction="column" gap={0.5}>
                  <Text element="h2">{t(labels.location)}</Text>
                  <Text variant="bodySmall" color="secondary">
                    Countries, regions, and cities where visitors are located.
                  </Text>
                </Stack>
                <ReportTabs
                  aria-label={t(labels.location)}
                  items={[
                    {
                      id: 'country',
                      label: t(labels.countries),
                      content: (
                        <MetricsTable type="country" title={t(labels.country)} {...tableProps} />
                      ),
                    },
                    {
                      id: 'region',
                      label: t(labels.regions),
                      content: (
                        <MetricsTable type="region" title={t(labels.region)} {...tableProps} />
                      ),
                    },
                    {
                      id: 'city',
                      label: t(labels.cities),
                      content: <MetricsTable type="city" title={t(labels.city)} {...tableProps} />,
                    },
                  ]}
                />
              </Panel>
            </GridRow>

            <GridRow layout="two-one" {...rowProps}>
              <Panel
                paddingX="0"
                paddingY="0"
                style={{ gridColumn: isMobile ? 'span 1' : 'span 2' }}
              >
                <WorldMap websiteId={websiteId} />
              </Panel>

              <Panel>
                <Stack direction="column" gap={0.5}>
                  <Text element="h2">{t(labels.traffic)}</Text>
                  <Text variant="bodySmall" color="secondary">
                    When visits peak across the week.
                  </Text>
                </Stack>
                <hr style={{ margin: '0 0 16px' }} />
                <WeeklyTraffic websiteId={websiteId} />
              </Panel>
            </GridRow>
          </Grid>
        </Stack>
      </section>
    </Stack>
  );
}
