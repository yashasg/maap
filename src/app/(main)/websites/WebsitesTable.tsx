import { Text } from '@grafana/ui';
import { type ReactNode, useMemo } from 'react';
import { DateDistance } from '@/components/common/DateDistance';
import { LinkButton } from '@/components/common/LinkButton';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { SortableLabel } from '@/components/common/SortableLabel';
import { useMessages, useNavigation, useWebsiteListChartsQuery } from '@/components/hooks';
import { SquarePen } from '@/components/icons';
import type { Website } from '@/generated/prisma/client';
import { decodePunycodeDomain } from '@/lib/format';
import { formatPlatformDomain } from './WebsiteAddForm';
import { WebsiteSparkline } from './WebsiteSparkline';

export interface WebsitesTableProps extends Omit<RecordsTableProps<Website>, 'columns'> {
  showActions?: boolean;
  renderLink?: (row: Website) => ReactNode;
}

export function WebsitesTable({
  showActions,
  renderLink,
  data = [],
  ...props
}: WebsitesTableProps) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();
  const websiteIds = useMemo(() => data.map(row => row.id), [data]);
  const chartsQuery = useWebsiteListChartsQuery(websiteIds);
  const charts = chartsQuery.data?.data || {};
  const isChartLoading = chartsQuery.isLoading && !chartsQuery.data;

  return (
    <RecordsTable
      {...props}
      data={data}
      getRowId={row => row.id}
      columns={[
        {
          id: 'name',
          label: <SortableLabel label={t(labels.name)} sortKey="name" />,
          render: renderLink ?? (row => row.name),
        },
        {
          id: 'domain',
          label: <SortableLabel label={t(labels.domain)} sortKey="domain" />,
          render: row => {
            const label = formatPlatformDomain(row.domain) ?? decodePunycodeDomain(row.domain);
            return (
              <span style={{ display: 'flex', minWidth: 0, maxWidth: '100%' }}>
                <Text truncate title={row.domain ?? undefined}>
                  {label}
                </Text>
              </span>
            );
          },
        },
        {
          id: 'chart',
          label: <span style={{ whiteSpace: 'normal' }}>{`${t(labels.visitors)} (7d)`}</span>,
          render: row => {
            const chart = charts[row.id];

            return (
              <WebsiteSparkline
                values={chart?.values}
                total={chart?.total}
                isLoading={isChartLoading}
              />
            );
          },
        },
        {
          id: 'created',
          label: (
            <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
          ),
          width: '180px',
          render: row => <DateDistance date={new Date(row.createdAt)} />,
        },
        ...(showActions
          ? [
              {
                id: 'action',
                label: ' ',
                align: 'end' as const,
                width: '48px',
                render: row => {
                  const websiteId = row.id;

                  return (
                    <LinkButton
                      href={renderUrl(`/websites/${websiteId}/settings`)}
                      variant="quiet"
                      aria-label={t(labels.edit)}
                      data-test="link-button-edit"
                    >
                      <SquarePen size={16} aria-hidden />
                    </LinkButton>
                  );
                },
              },
            ]
          : []),
      ]}
    />
  );
}
