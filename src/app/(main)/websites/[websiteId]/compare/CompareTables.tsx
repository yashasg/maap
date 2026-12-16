import { Combobox, Field, Grid, Stack, Text, useTheme2 } from '@grafana/ui';
import { useState } from 'react';
import { DateDisplay } from '@/components/common/DateDisplay';
import { Panel } from '@/components/common/Panel';
import { useDateRange, useMessages, useNavigation, useTimezone } from '@/components/hooks';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { formatNumber } from '@/lib/format';

export function CompareTables({ websiteId }: { websiteId: string }) {
  const theme = useTheme2();
  const [data, setData] = useState([]);
  const { timezone, toUtc } = useTimezone();
  const { dateRange, dateCompare } = useDateRange({ timezone });
  const { t, labels } = useMessages();
  const {
    router,
    updateParams,
    query: { view = 'path' },
  } = useNavigation();
  const { startDate, endDate } = dateCompare;

  const params = {
    startAt: +toUtc(startDate),
    endAt: +toUtc(endDate),
  };

  const renderPath = (view: string) => {
    return updateParams({ view });
  };

  const items = [
    {
      id: 'path',
      label: t(labels.path),
    },
    {
      id: 'channel',
      label: t(labels.channels),
    },
    {
      id: 'referrer',
      label: t(labels.referrers),
    },
    {
      id: 'browser',
      label: t(labels.browsers),
    },
    {
      id: 'os',
      label: t(labels.os),
    },
    {
      id: 'device',
      label: t(labels.devices),
    },
    {
      id: 'country',
      label: t(labels.countries),
    },
    {
      id: 'region',
      label: t(labels.regions),
    },
    {
      id: 'city',
      label: t(labels.cities),
    },
    {
      id: 'language',
      label: t(labels.languages),
    },
    {
      id: 'screen',
      label: t(labels.screens),
    },
    {
      id: 'event',
      label: t(labels.events),
    },
    {
      id: 'utmSource',
      label: t(labels.utmSource),
    },
    {
      id: 'utmMedium',
      label: t(labels.utmMedium),
    },
    {
      id: 'utmCampaign',
      label: t(labels.utmCampaign),
    },
    {
      id: 'utmContent',
      label: t(labels.utmContent),
    },
    {
      id: 'utmTerm',
      label: t(labels.utmTerm),
    },
    {
      id: 'hostname',
      label: t(labels.hostname),
    },
    {
      id: 'distinctId',
      label: t(labels.distinctId),
    },
    {
      id: 'tag',
      label: t(labels.tags),
    },
  ];

  const renderChange = ({ label, count }) => {
    const prev = data.find(d => d.x === label)?.y;
    const value = count - prev;
    const change = Math.abs(((count - prev) / prev) * 100);

    return (
      !Number.isNaN(change) && (
        <div style={{ display: 'flex', alignItems: 'center', marginRight: 12 }}>
          <ChangeLabel value={value}>{formatNumber(change)}%</ChangeLabel>
        </div>
      )
    );
  };

  const handleChange = (id: string) => {
    router.push(renderPath(id));
  };

  return (
    <>
      <Field label={t(labels.compare)} noMargin style={{ maxWidth: 300 }}>
        <Combobox
          value={view}
          options={items.map(({ id, label }) => ({ value: id, label }))}
          onChange={({ value }) => handleChange(value)}
        />
      </Field>
      <Panel minHeight="300px">
        <Grid columns={{ xs: 1, lg: 2 }} gap={3}>
          <Stack direction="column" gap={3}>
            <Stack gap={0} alignItems="center" justifyContent="space-between">
              <Text element="h2" variant="h5">
                {t(labels.previous)}
              </Text>
              <DateDisplay startDate={startDate} endDate={endDate} />
            </Stack>
            <MetricsTable
              websiteId={websiteId}
              type={view}
              limit={20}
              showMore={false}
              params={params}
              onDataLoad={setData}
            />
          </Stack>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 24,
              paddingInlineStart: 24,
              borderInlineStart: `1px solid ${theme.colors.border.weak}`,
            }}
          >
            <Stack gap={0} alignItems="center" justifyContent="space-between">
              <Text element="h2" variant="h5">
                {t(labels.current)}
              </Text>
              <DateDisplay startDate={dateRange.startDate} endDate={dateRange.endDate} />
            </Stack>
            <MetricsTable
              websiteId={websiteId}
              type={view}
              limit={20}
              showMore={false}
              renderChange={renderChange}
            />
          </div>
        </Grid>
      </Panel>
    </>
  );
}
