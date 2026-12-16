import { Grid, Stack, Text, useTheme2 } from '@grafana/ui';
import { PieChart } from '@/components/charts/PieChart';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { useMessages, useUTMMetricsQuery } from '@/components/hooks';
import { ListTable } from '@/components/metrics/ListTable';
import { getSeriesColors } from '@/lib/colors';
import { UTM_PARAMS } from '@/lib/constants';

export interface UTMProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
}

export function UTM(props: UTMProps) {
  return (
    <Stack direction="column" gap={1.5}>
      {UTM_PARAMS.map(param => (
        <UTMDimension key={param} {...props} param={param} />
      ))}
    </Stack>
  );
}

function UTMDimension({ websiteId, startDate, endDate, param }: UTMProps & { param: string }) {
  const { t, labels } = useMessages();
  const {
    data: items = [],
    error,
    isLoading,
  } = useUTMMetricsQuery({ websiteId, startDate, endDate, type: param });
  const seriesColors = getSeriesColors(useTheme2());
  const chartData = {
    labels: items.map(({ utm }) => utm),
    datasets: [
      {
        data: items.map(({ views }) => views),
        backgroundColor: seriesColors,
        borderWidth: 0,
      },
    ],
  };
  const total = items.reduce((sum, { views }) => {
    return +sum + +views;
  }, 0);

  return (
    <LoadingPanel data={items} isLoading={isLoading} error={error} minHeight="300px">
      <Panel>
        <Grid columns={{ xs: 1, md: 2 }} gap={3}>
          <Stack direction="column" gap={0}>
            <Text element="h2">
              <span style={{ textTransform: 'capitalize' }}>{param.replace(/^utm_/, '')}</span>
            </Text>
            <ListTable
              metric={t(labels.views)}
              data={items.map(({ utm, views }) => ({
                label: utm,
                count: views,
                percent: (views / total) * 100,
              }))}
            />
          </Stack>
          <Stack direction="column" gap={0}>
            <PieChart type="doughnut" chartData={chartData} />
          </Stack>
        </Grid>
      </Panel>
    </LoadingPanel>
  );
}
