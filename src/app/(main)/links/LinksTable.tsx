import { useMemo } from 'react';
import { WebsiteSparkline } from '@/app/(main)/websites/WebsiteSparkline';
import { DateDistance } from '@/components/common/DateDistance';
import { ExternalLink } from '@/components/common/ExternalLink';
import Link from '@/components/common/Link';
import {
  type RecordColumn,
  RecordsTable,
  type RecordsTableProps,
} from '@/components/common/RecordsTable';
import { SortableLabel } from '@/components/common/SortableLabel';
import { useLinkListChartsQuery, useMessages, useNavigation, useSlug } from '@/components/hooks';
import { LinkDeleteButton } from './LinkDeleteButton';
import { LinkEditButton } from './LinkEditButton';

type RowData = { id: string; name: string; slug: string; url: string; createdAt: string };
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export interface LinksTableProps extends TableProps {
  showActions?: boolean;
}

export function LinksTable({ showActions, data = [], displayMode }: LinksTableProps) {
  const { t, labels } = useMessages();
  const { websiteId, renderUrl } = useNavigation();
  const { getSlugUrl } = useSlug('link');
  const linkIds = useMemo(() => data.map(row => row.id), [data]);
  const chartsQuery = useLinkListChartsQuery(linkIds);
  const charts = chartsQuery.data?.data || {};
  const isChartLoading = chartsQuery.isLoading && !chartsQuery.data;

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'name',
      label: <SortableLabel label={t(labels.name)} sortKey="name" />,
      render: ({ id, name }) => {
        return <Link href={renderUrl(`/links/${id}`)}>{name}</Link>;
      },
    },
    {
      id: 'slug',
      label: <SortableLabel label={t(labels.link)} sortKey="slug" />,
      render: ({ slug }) => {
        const url = getSlugUrl(slug);
        return <ExternalLink href={url}>{url}</ExternalLink>;
      },
    },
    {
      id: 'url',
      label: <SortableLabel label={t(labels.destinationUrl)} sortKey="url" />,
      render: ({ url }) => {
        return <ExternalLink href={url}>{url}</ExternalLink>;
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
  ];
  if (showActions)
    columns.push({
      id: 'action',
      align: 'end',
      width: '96px',
      render: ({ id, name }) => {
        return (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <LinkEditButton linkId={id} />
            <LinkDeleteButton linkId={id} websiteId={websiteId} name={name} />
          </div>
        );
      },
    });
  return (
    <RecordsTable
      data={data}
      displayMode={displayMode}
      columns={columns}
      getRowId={row => row.id}
    />
  );
}
