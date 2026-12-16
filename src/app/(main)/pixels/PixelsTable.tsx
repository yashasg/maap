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
import { useMessages, useNavigation, usePixelListChartsQuery, useSlug } from '@/components/hooks';
import { PixelDeleteButton } from './PixelDeleteButton';
import { PixelEditButton } from './PixelEditButton';

type RowData = { id: string; name: string; slug: string; createdAt: string };
type TableProps = Omit<RecordsTableProps<RowData>, 'columns'>;
export interface PixelsTableProps extends TableProps {
  showActions?: boolean;
}

export function PixelsTable({ showActions, data = [], displayMode }: PixelsTableProps) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();
  const { getSlugUrl } = useSlug('pixel');
  const pixelIds = useMemo(() => data.map(row => row.id), [data]);
  const chartsQuery = usePixelListChartsQuery(pixelIds);
  const charts = chartsQuery.data?.data || {};
  const isChartLoading = chartsQuery.isLoading && !chartsQuery.data;

  const columns: RecordColumn<RowData>[] = [
    {
      id: 'name',
      label: <SortableLabel label={t(labels.name)} sortKey="name" />,
      render: ({ id, name }) => {
        return <Link href={renderUrl(`/pixels/${id}`)}>{name}</Link>;
      },
    },
    {
      id: 'url',
      label: <SortableLabel label="URL" sortKey="slug" />,
      render: ({ slug }) => {
        const url = getSlugUrl(slug);
        return (
          <ExternalLink href={url} prefetch={false}>
            {url}
          </ExternalLink>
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
  ];
  if (showActions)
    columns.push({
      id: 'action',
      align: 'end',
      width: '96px',
      render: row => {
        const { id, name } = row;

        return (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <PixelEditButton pixelId={id} />
            <PixelDeleteButton pixelId={id} name={name} />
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
