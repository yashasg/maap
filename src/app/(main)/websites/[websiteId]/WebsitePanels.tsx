import { Column, Grid, Heading, Row, Tab, TabList, TabPanel, Tabs, Text } from '@umami/react-zen';
import { GridRow } from '@/components/common/GridRow';
import { Panel } from '@/components/common/Panel';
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
    <Column gap="6">
      <section aria-labelledby="website-panels-plan">
        <Column gap="3">
          <Column gap="1">
            <Heading id="website-panels-plan" size="xl">
              Where people go and how they arrive
            </Heading>
            <Text size="sm" color="muted" style={{ maxWidth: '70ch' }}>
              Inspect top pages and traffic sources to decide what to improve next. Counts show
              unique people (visitors).
            </Text>
          </Column>
          <GridRow layout="two" {...rowProps}>
            <Panel>
              <Column gap="1">
                <Heading size="2xl">{t(labels.pages)}</Heading>
                <Text size="sm" color="muted">
                  Most-visited routes, entry pages, and where people leave.
                </Text>
              </Column>
              <Tabs>
                <TabList>
                  <Tab id="path">{t(labels.path)}</Tab>
                  <Tab id="fullPath">{t(labels.url)}</Tab>
                  <Tab id="entry">{t(labels.entry)}</Tab>
                  <Tab id="exit">{t(labels.exit)}</Tab>
                </TabList>
                <TabPanel id="path">
                  <MetricsTable type="path" title={t(labels.path)} {...tableProps} />
                </TabPanel>
                <TabPanel id="fullPath">
                  <MetricsTable type="fullPath" title={t(labels.url)} {...tableProps} />
                </TabPanel>
                <TabPanel id="entry">
                  <MetricsTable type="entry" title={t(labels.path)} {...tableProps} />
                </TabPanel>
                <TabPanel id="exit">
                  <MetricsTable type="exit" title={t(labels.path)} {...tableProps} />
                </TabPanel>
              </Tabs>
            </Panel>
            <Panel>
              <Column gap="1">
                <Heading size="2xl">{t(labels.sources)}</Heading>
                <Text size="sm" color="muted">
                  Referrers and channels bringing people to this site.
                </Text>
              </Column>
              <Tabs>
                <TabList>
                  <Tab id="referrer">{t(labels.referrers)}</Tab>
                  <Tab id="channel">{t(labels.channels)}</Tab>
                </TabList>
                <TabPanel id="referrer">
                  <MetricsTable type="referrer" title={t(labels.referrer)} {...tableProps} />
                </TabPanel>
                <TabPanel id="channel">
                  <MetricsTable type="channel" title={t(labels.channel)} {...tableProps} />
                </TabPanel>
              </Tabs>
            </Panel>
          </GridRow>
        </Column>
      </section>

      <section aria-labelledby="website-panels-build">
        <Column gap="3">
          <Column gap="1">
            <Heading id="website-panels-build" size="xl">
              Devices, browsers, and locations
            </Heading>
            <Text size="sm" color="muted" style={{ maxWidth: '70ch' }}>
              Check which browsers, devices, and regions to test and support. Counts show unique
              people (visitors).
            </Text>
          </Column>
          <Grid gap="3">
            <GridRow layout="two" {...rowProps}>
              <Panel>
                <Column gap="1">
                  <Heading size="2xl">{t(labels.environment)}</Heading>
                  <Text size="sm" color="muted">
                    Browsers, operating systems, and device types.
                  </Text>
                </Column>
                <Tabs>
                  <TabList>
                    <Tab id="browser">{t(labels.browsers)}</Tab>
                    <Tab id="os">{t(labels.os)}</Tab>
                    <Tab id="device">{t(labels.devices)}</Tab>
                  </TabList>
                  <TabPanel id="browser">
                    <MetricsTable type="browser" title={t(labels.browser)} {...tableProps} />
                  </TabPanel>
                  <TabPanel id="os">
                    <MetricsTable type="os" title={t(labels.os)} {...tableProps} />
                  </TabPanel>
                  <TabPanel id="device">
                    <MetricsTable type="device" title={t(labels.device)} {...tableProps} />
                  </TabPanel>
                </Tabs>
              </Panel>

              <Panel>
                <Column gap="1">
                  <Heading size="2xl">{t(labels.location)}</Heading>
                  <Text size="sm" color="muted">
                    Countries, regions, and cities where visitors are located.
                  </Text>
                </Column>
                <Tabs>
                  <TabList>
                    <Tab id="country">{t(labels.countries)}</Tab>
                    <Tab id="region">{t(labels.regions)}</Tab>
                    <Tab id="city">{t(labels.cities)}</Tab>
                  </TabList>
                  <TabPanel id="country">
                    <MetricsTable type="country" title={t(labels.country)} {...tableProps} />
                  </TabPanel>
                  <TabPanel id="region">
                    <MetricsTable type="region" title={t(labels.region)} {...tableProps} />
                  </TabPanel>
                  <TabPanel id="city">
                    <MetricsTable type="city" title={t(labels.city)} {...tableProps} />
                  </TabPanel>
                </Tabs>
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
                <Column gap="1">
                  <Heading size="2xl">{t(labels.traffic)}</Heading>
                  <Text size="sm" color="muted">
                    When visits peak across the week.
                  </Text>
                </Column>
                <Row border="bottom" marginBottom="4" />
                <WeeklyTraffic websiteId={websiteId} />
              </Panel>
            </GridRow>
          </Grid>
        </Column>
      </section>
    </Column>
  );
}
