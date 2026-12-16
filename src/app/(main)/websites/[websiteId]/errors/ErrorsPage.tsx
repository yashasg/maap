'use client';

import { Stack, Text } from '@grafana/ui';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/common/Badge';
import { DataGrid } from '@/components/common/DataGrid';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import { RecordsTable } from '@/components/common/RecordsTable';
import { useNavigation } from '@/components/hooks/useNavigation';
import { WebsiteControls } from '../WebsiteControls';
import { ErrorFilters, ErrorStats, useErrorFilters, useErrorQuery } from './ErrorShared';

interface IssueRow {
  id: string;
  title: string;
  status: string;
  visits: number;
  occurrences: number;
  firstSeen: string;
  lastSeen: string;
}

export function ErrorsPage({ websiteId }: { websiteId: string }) {
  const t = useTranslations('errorTracking');
  const filters = useErrorFilters();
  const issues = useErrorQuery(websiteId, '', filters);
  const stats = useErrorQuery(websiteId, '/stats', filters);
  const { renderUrl } = useNavigation();

  return (
    <Stack direction="column" gap={1.5}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />
      <LoadingPanel
        data={stats.data}
        isLoading={stats.isLoading}
        error={stats.error}
        minHeight="300px"
      >
        {stats.data && <ErrorStats data={stats.data} {...filters} />}
      </LoadingPanel>
      <Panel title={t('title')}>
        <ErrorFilters websiteId={websiteId} />
        <DataGrid query={issues} allowSearch searchWidth={280} autoFocus={false}>
          {({ data }) => (
            <RecordsTable<IssueRow>
              data={data}
              getRowId={row => row.id}
              columns={[
                {
                  id: 'title',
                  label: t('issue'),
                  width: '2fr',
                  render: row => (
                    <Link
                      href={renderUrl(`/websites/${websiteId}/errors/${row.id}`, {
                        page: undefined,
                        occurrence: undefined,
                        status: undefined,
                      })}
                    >
                      <span style={{ overflowWrap: 'anywhere' }}>
                        <Text weight="bold">{row.title}</Text>
                      </span>
                    </Link>
                  ),
                },
                {
                  id: 'status',
                  label: t('status'),
                  render: row => (
                    <Badge
                      variant={
                        row.status === 'resolved'
                          ? 'good'
                          : row.status === 'ignored'
                            ? 'gray'
                            : 'warning'
                      }
                    >
                      {t(row.status)}
                    </Badge>
                  ),
                },
                {
                  id: 'occurrences',
                  label: t('occurrences'),
                  align: 'end',
                  render: row => row.occurrences.toLocaleString(),
                },
                {
                  id: 'visits',
                  label: t('visits'),
                  align: 'end',
                  render: row => row.visits.toLocaleString(),
                },
                {
                  id: 'firstSeen',
                  label: t('firstSeen'),
                  render: row => <DateDistance date={new Date(row.firstSeen)} />,
                },
                {
                  id: 'lastSeen',
                  label: t('lastSeen'),
                  render: row => <DateDistance date={new Date(row.lastSeen)} />,
                },
              ]}
            />
          )}
        </DataGrid>
      </Panel>
    </Stack>
  );
}
