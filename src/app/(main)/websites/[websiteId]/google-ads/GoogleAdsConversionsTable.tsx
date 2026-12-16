import { Text } from '@grafana/ui';
import { useTranslations } from 'next-intl';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { RecordsTable } from '@/components/common/RecordsTable';
import { type GoogleAdsRow, useGoogleAdsQuery, useLocale, useMobile } from '@/components/hooks';
import { formatConversions, formatEnum, formatMoney } from './format';

export interface GoogleAdsConversionsTableProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  limit?: number;
}

/** Conversions per conversion action, as on Google's "All conversions" page. */
export function GoogleAdsConversionsTable({
  websiteId,
  startDate,
  endDate,
  limit = 50,
}: GoogleAdsConversionsTableProps) {
  const t = useTranslations('googleAds');
  const { locale } = useLocale();
  const { isPhone } = useMobile();
  const { data, isLoading, error } = useGoogleAdsQuery({
    websiteId,
    startDate,
    endDate,
    dimension: 'conversion_action',
    limit,
  });
  const currency = data?.currencyCode ?? null;

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error} minHeight="200px">
      {data?.rows?.length === 0 && <Empty />}
      {data?.rows?.length > 0 && (
        <RecordsTable
          data={data.rows}
          displayMode={isPhone ? 'cards' : 'table'}
          columns={[
            {
              id: 'name',
              label: t('conversionAction'),
              width: 'minmax(160px, 1fr)',
              render: (row: GoogleAdsRow) => <ActionName row={row} />,
            },
            {
              id: 'conversions',
              label: t('conversions'),
              align: 'end',
              width: '120px',
              render: (row: GoogleAdsRow) => formatConversions(row.conversions),
            },
            {
              id: 'conversionsValue',
              label: t('conversionValue'),
              align: 'end',
              width: '150px',
              render: (row: GoogleAdsRow) => formatMoney(row.conversionsValue, currency, locale),
            },
            {
              id: 'allConversions',
              label: t('allConversions'),
              align: 'end',
              width: '120px',
              render: (row: GoogleAdsRow) => formatConversions(row.allConversions),
            },
            {
              id: 'allConversionsValue',
              label: t('allConversionsValue'),
              align: 'end',
              width: '150px',
              render: (row: GoogleAdsRow) => formatMoney(row.allConversionsValue, currency, locale),
            },
          ]}
        />
      )}
    </LoadingPanel>
  );
}

function ActionName({ row }: { row: GoogleAdsRow }) {
  // Cards size to their content, so a name that cannot wrap would push them past the panel.
  const { isPhone } = useMobile();
  const category = row.parent ? formatEnum(row.parent) : null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: '0',
        width: '100%',
        overflow: 'hidden',
      }}
    >
      <Text truncate={!isPhone} title={row.name}>
        {row.name}
      </Text>
      {category && (
        <Text truncate={!isPhone} variant="bodySmall" color="secondary">
          {category}
        </Text>
      )}
    </div>
  );
}
