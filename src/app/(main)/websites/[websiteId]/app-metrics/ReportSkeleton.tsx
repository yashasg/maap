import { Box, Stack, Text } from '@grafana/ui';
import type { ReactNode } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { ListTableSkeleton } from '@/components/metrics/ListTable';
import acquisition from './acquisition/Screen.module.css';
import overview from './overview/Overview.module.css';
import layout from './ReportLayout.module.css';
import type { AppReport } from './sections';
import versions from './versions/Versions.module.css';

const placeholder = { backgroundColor: 'secondary', borderRadius: 'default' } as const;
const titlePlaceholder = (
  <Stack direction="column" width="100%" aria-hidden>
    <Box {...placeholder} height="0.875rem" />
    <Box {...placeholder} width="60%" height="0.875rem" />
  </Stack>
);

export const deviceMetrics = [
  {
    id: 'models',
    title: 'Models',
    description: 'Device model names reported on each signal.',
    visualization: 'list',
  },
  {
    id: 'systemVersions',
    title: 'System Versions',
    description: 'Full operating system versions reported by the SDK.',
    visualization: 'donut',
  },
  {
    id: 'types',
    title: 'Types',
    description: 'Technical hardware identifiers reported as model names.',
    visualization: 'list',
  },
  {
    id: 'platforms',
    title: 'Platforms',
    description: 'SDK-reported platforms such as iOS, macOS, Android, or visionOS.',
    visualization: 'donut',
  },
  {
    id: 'screenWidths',
    title: 'Screen Resolution Width',
    description: 'Reported screen width in points.',
    visualization: 'list',
  },
  {
    id: 'screenHeights',
    title: 'Screen Resolution Height',
    description: 'Reported screen height in points.',
    visualization: 'list',
  },
  {
    id: 'colorSchemes',
    title: 'Color Scheme',
    description: 'Light or dark appearance reported for each signal.',
    visualization: 'donut',
  },
  {
    id: 'orientations',
    title: 'Orientation',
    description: 'Device orientation reported by the SDK.',
    visualization: 'donut',
  },
] as const;

export function DevicesLayout({ children }: { children: ReactNode }) {
  return (
    <Stack direction="column" gap={3} minWidth={0}>
      <Stack direction="column">
        <Text element="h2">Devices</Text>
        <div style={{ maxWidth: '65ch' }}>
          <Text color="secondary">
            Understand the hardware, operating systems, display sizes, and appearance settings
            reported by your app.
          </Text>
        </div>
      </Stack>
      <div className={layout.metrics}>{children}</div>
    </Stack>
  );
}

export function DeviceMetricSkeleton({ visualization }: { visualization: 'list' | 'donut' }) {
  const table = <ListTableSkeleton title="Reported value" metric="Signals" itemCount={7} />;
  return (
    <Stack direction="column" gap={0} minHeight="290px" minWidth={0} data-report-skeleton="device">
      {visualization === 'donut' ? (
        <div className={layout.devices}>
          <Stack
            direction="column"
            gap={0}
            height="230px"
            alignItems="center"
            justifyContent="center"
            aria-hidden
          >
            <Box backgroundColor="secondary" borderRadius="circle" width="180px" height="180px" />
          </Stack>
          {table}
        </div>
      ) : (
        table
      )}
    </Stack>
  );
}

export function AcquisitionHeader() {
  return (
    <PageHeader
      title="Acquisition"
      description="See when identified app users first arrived and how those new users are distributed."
      showBorder={false}
    />
  );
}

export function AcquisitionSkeleton() {
  return (
    <Stack
      direction="column"
      gap={3}
      role="status"
      aria-label="Loading acquisition report"
      data-report-skeleton="acquisition"
    >
      <section className={acquisition.identity} aria-hidden>
        <Stack direction="column" width="100%">
          <Box {...placeholder} width="160px" height="18px" />
          <Box {...placeholder} width="60%" height="21px" />
          {titlePlaceholder}
        </Stack>
        <div className={acquisition.summary}>
          {[0, 1].map(index => (
            <Stack direction="column" key={index}>
              <Box {...placeholder} width="108px" height="1rem" />
              <Box {...placeholder} width="60px" height="30px" />
            </Stack>
          ))}
        </div>
      </section>
      {[8, 6, 2, 2].map((count, group) => (
        <Stack direction="column" gap={1.5} key={group} aria-hidden>
          {group > 0 && <Box {...placeholder} width="240px" height="24px" />}
          <div className={acquisition.grid}>
            {Array.from({ length: count }, (_, index) => (
              <article className={acquisition.card} key={index}>
                <div className={acquisition.cardHeader}>{titlePlaceholder}</div>
                <Box {...placeholder} width="100%" height="178px" />
              </article>
            ))}
          </div>
        </Stack>
      ))}
    </Stack>
  );
}

export function VersionsLayout({ children }: { children: ReactNode }) {
  return (
    <section className={versions.screen} aria-labelledby="versions-title">
      <div className={versions.intro} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Text element="h2" id="versions-title">
          Versions
        </Text>
        <Text color="secondary">
          See which app, build, and SDK versions generated events in the selected date range and
          Test Mode scope.
        </Text>
      </div>
      <div className={versions.panels}>{children}</div>
    </section>
  );
}

export function VersionSkeleton() {
  const { t, labels } = useMessages();
  return (
    <div
      className={versions.list}
      role="status"
      aria-label={t(labels.loading)}
      data-report-skeleton="versions"
    >
      {[0, 1, 2, 3].map(index => (
        <div className={versions.row} key={index} aria-hidden>
          <div className={versions.rowHeader}>
            <Box {...placeholder} width="30%" height="21px" />
            <Box {...placeholder} width="45%" height="21px" />
          </div>
          <Box {...placeholder} width="100%" height="8px" />
        </div>
      ))}
    </div>
  );
}

export function OverviewSkeleton({ comparing = false }: { comparing?: boolean }) {
  const { t, labels } = useMessages();
  return (
    <div
      className={overview.screen}
      role="status"
      aria-label={t(labels.loading)}
      data-report-skeleton="overview"
      data-comparing={comparing}
    >
      <div className={overview.metricStrip} aria-hidden>
        {[0, 1, 2, 3, 4].map(index => (
          <div className={overview.fact} key={index}>
            <Box {...placeholder} width="70%" height="1rem" />
            <Box {...placeholder} width="4rem" height={index < 3 ? '32px' : '22px'} />
            {index < 3 && <Box {...placeholder} width="50%" height="1rem" />}
          </div>
        ))}
      </div>
      <Box
        backgroundColor="primary"
        borderColor="weak"
        borderStyle="solid"
        borderRadius="default"
        display="flex"
        direction="column"
        padding={1.5}
        gap={1}
        minHeight="var(--daily-height)"
        aria-hidden
      >
        {titlePlaceholder}
        <Box {...placeholder} width="100%" height="14rem" />
      </Box>
      <div className={overview.detailGrid} aria-hidden>
        {[0, 1, 2].map(index => (
          <Panel className={overview.detailPanel} key={index}>
            <Box {...placeholder} width="50%" height="24px" />
            <VersionSkeleton />
          </Panel>
        ))}
      </div>
    </div>
  );
}

export function ReportSkeleton({ screen }: { screen: AppReport }) {
  if (screen === 'overview') return <OverviewSkeleton />;
  if (screen === 'acquisition') {
    return (
      <Stack direction="column" gap={2.5} minWidth={0}>
        <AcquisitionHeader />
        <AcquisitionSkeleton />
      </Stack>
    );
  }
  if (screen === 'devices') {
    return (
      <DevicesLayout>
        {deviceMetrics.map(metric => (
          <Panel key={metric.id} title={metric.title} minHeight="390px">
            <Text color="secondary">{metric.description}</Text>
            <DeviceMetricSkeleton visualization={metric.visualization} />
          </Panel>
        ))}
      </DevicesLayout>
    );
  }
  if (screen === 'versions') {
    return (
      <VersionsLayout>
        {['App Versions', 'Build Numbers', 'SDK Versions'].map(title => (
          <Panel className={versions.panel} title={title} key={title}>
            <VersionSkeleton />
          </Panel>
        ))}
      </VersionsLayout>
    );
  }
  return (
    <LoadingPanel isLoading minHeight="400px">
      {null}
    </LoadingPanel>
  );
}
