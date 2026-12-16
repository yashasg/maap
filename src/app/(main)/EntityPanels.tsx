import { Text } from '@grafana/ui';
import { GridRow } from '@/components/common/GridRow';
import { Panel } from '@/components/common/Panel';
import { ReportTabs } from '@/components/common/ReportTabs';
import { useMessages } from '@/components/hooks';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { WorldMap } from '@/components/metrics/WorldMap';

export function EntityPanels({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const metric = (id: string, label: string, title: string) => ({
    id,
    label,
    content: (
      <MetricsTable
        websiteId={websiteId}
        type={id}
        title={title}
        metric={t(labels.visitors)}
        limit={10}
        showMore
      />
    ),
  });

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <GridRow layout="two" minHeight={570}>
        <Panel>
          <Text element="h2" variant="h4">
            {t(labels.sources)}
          </Text>
          <ReportTabs
            aria-label={t(labels.sources)}
            items={[
              metric('referrer', t(labels.referrers), t(labels.domain)),
              metric('channel', t(labels.channels), t(labels.type)),
            ]}
          />
        </Panel>
        <Panel>
          <Text element="h2" variant="h4">
            {t(labels.environment)}
          </Text>
          <ReportTabs
            aria-label={t(labels.environment)}
            items={[
              metric('browser', t(labels.browsers), t(labels.browser)),
              metric('os', t(labels.os), t(labels.os)),
              metric('device', t(labels.devices), t(labels.device)),
            ]}
          />
        </Panel>
      </GridRow>
      <GridRow layout="two" minHeight={570}>
        <Panel padding="0">
          <WorldMap websiteId={websiteId} />
        </Panel>
        <Panel>
          <Text element="h2" variant="h4">
            {t(labels.location)}
          </Text>
          <ReportTabs
            aria-label={t(labels.location)}
            items={[
              metric('country', t(labels.countries), t(labels.country)),
              metric('region', t(labels.regions), t(labels.region)),
              metric('city', t(labels.cities), t(labels.city)),
            ]}
          />
        </Panel>
      </GridRow>
    </div>
  );
}
