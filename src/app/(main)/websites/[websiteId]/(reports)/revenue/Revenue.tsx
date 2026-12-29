import { Box, Combobox, Grid, Stack, Text } from '@grafana/ui';
import { useMemo, useState } from 'react';
import { GridRow } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { ReportTabs } from '@/components/common/ReportTabs';
import {
  useDateRange,
  useMessages,
  useNavigation,
  useRevenueChartQuery,
  useRevenueStatsQuery,
  useTimezone,
} from '@/components/hooks';
import { CurrencySelect } from '@/components/input/CurrencySelect';
import { CURRENCY_CONFIG, DEFAULT_CURRENCY } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';
import { SessionModal } from '../../sessions/SessionModal';
import { RevenueChart } from './RevenueChart';
import { RevenueMetricsBar } from './RevenueMetricsBar';
import { RevenueMetricsTable } from './RevenueMetricsTable';
import { RevenueSessionsDataTable } from './RevenueSessionsDataTable';

type RevenueChartMode = 'period' | 'cumulative';

export function useRevenueReport(websiteId: string) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
    compare,
  } = useDateRange({ timezone });
  const [currency, setCurrency] = useState<string>(
    () => getItem(CURRENCY_CONFIG) || process.env.defaultCurrency || DEFAULT_CURRENCY,
  );
  const statsQuery = useRevenueStatsQuery({ websiteId, currency, compare });

  const onCurrencyChange = (value: string) => {
    setCurrency(value);
    setItem(CURRENCY_CONFIG, value);
  };

  return { websiteId, startDate, endDate, unit, currency, onCurrencyChange, statsQuery };
}

export type RevenueProps = ReturnType<typeof useRevenueReport>;

export function Revenue({
  websiteId,
  startDate,
  endDate,
  unit,
  currency,
  onCurrencyChange,
  statsQuery,
}: RevenueProps) {
  const [sourceTab, setSourceTab] = useState('referrer');
  const [locationTab, setLocationTab] = useState('country');
  const {
    router,
    query: { revenueChart },
    updateParams,
  } = useNavigation();
  const revenueChartMode: RevenueChartMode =
    revenueChart === 'cumulative' ? 'cumulative' : 'period';

  const handleRevenueChartModeChange = (value: RevenueChartMode) => {
    router.push(updateParams({ revenueChart: value }));
  };

  const { t, labels } = useMessages();
  const chartQuery = useRevenueChartQuery(websiteId, currency);
  const data = useMemo(
    () =>
      chartQuery.data && statsQuery.data
        ? { chart: chartQuery.data.chart, total: statsQuery.data }
        : null,
    [chartQuery.data, statsQuery.data],
  );
  const error = chartQuery.error || statsQuery.error;
  const isFetching = chartQuery.isFetching || statsQuery.isFetching;
  const isLoading =
    chartQuery.isLoading ||
    statsQuery.isLoading ||
    chartQuery.isPlaceholderData ||
    statsQuery.isPlaceholderData;

  return (
    <Stack direction="column" gap={1.5}>
      <Box width="100%" maxWidth="280px">
        <CurrencySelect value={currency} onChange={onCurrencyChange} />
      </Box>
      <LoadingPanel data={data} isLoading={isLoading} isFetching={isFetching} error={error}>
        {data && (
          <Stack key={currency} direction="column" gap={1.5}>
            <RevenueMetricsBar data={data.total} currency={currency} />
            <Panel>
              <Stack gap={0} justifyContent="end">
                <Combobox<RevenueChartMode>
                  aria-label={t(labels.chart)}
                  width={18}
                  value={revenueChartMode}
                  onChange={({ value }) => handleRevenueChartModeChange(value)}
                  options={[
                    { value: 'period', label: t(labels.period) },
                    { value: 'cumulative', label: t(labels.cumulative) },
                  ]}
                />
              </Stack>
              <RevenueChart
                data={data.chart}
                mode={revenueChartMode}
                unit={unit}
                minDate={startDate}
                maxDate={endDate}
                currency={currency}
                allowBarDrill={true}
              />
            </Panel>
            <Grid gap={1.5}>
              <GridRow layout="two">
                <Panel>
                  <Text element="h2">{t(labels.sources)}</Text>
                  <ReportTabs
                    aria-label={t(labels.sources)}
                    value={sourceTab}
                    onChange={setSourceTab}
                    items={[
                      {
                        id: 'referrer',
                        label: t(labels.referrers),
                        content: (
                          <RevenueMetricsTable
                            websiteId={websiteId}
                            currency={currency}
                            type="referrer"
                            title={t(labels.referrer)}
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={sourceTab === 'referrer'}
                          />
                        ),
                      },
                      {
                        id: 'channel',
                        label: t(labels.channels),
                        content: (
                          <RevenueMetricsTable
                            websiteId={websiteId}
                            currency={currency}
                            type="channel"
                            title={t(labels.channel)}
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={sourceTab === 'channel'}
                          />
                        ),
                      },
                    ]}
                  />
                </Panel>
                <Panel>
                  <Text element="h2">{t(labels.location)}</Text>
                  <ReportTabs
                    aria-label={t(labels.location)}
                    value={locationTab}
                    onChange={setLocationTab}
                    items={[
                      {
                        id: 'country',
                        label: t(labels.countries),
                        content: (
                          <RevenueMetricsTable
                            websiteId={websiteId}
                            currency={currency}
                            type="country"
                            title={t(labels.country)}
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={locationTab === 'country'}
                          />
                        ),
                      },
                      {
                        id: 'region',
                        label: t(labels.regions),
                        content: (
                          <RevenueMetricsTable
                            websiteId={websiteId}
                            currency={currency}
                            type="region"
                            title={t(labels.region)}
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={locationTab === 'region'}
                          />
                        ),
                      },
                    ]}
                  />
                </Panel>
              </GridRow>
            </Grid>
            <Panel>
              <Text element="h2">{t(labels.customers)}</Text>
              <RevenueSessionsDataTable websiteId={websiteId} currency={currency} />
            </Panel>
          </Stack>
        )}
      </LoadingPanel>
      <SessionModal websiteId={websiteId} />
    </Stack>
  );
}
