'use client';
import { Button, Stack, Text } from '@grafana/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/common/Badge';
import { DataGrid } from '@/components/common/DataGrid';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { RecordsTable } from '@/components/common/RecordsTable';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useApi } from '@/components/hooks/useApi';
import { useFormat } from '@/components/hooks/useFormat';
import { useNavigation } from '@/components/hooks/useNavigation';
import { useTimezone } from '@/components/hooks/useTimezone';
import { ArrowLeft } from '@/components/icons';
import { SessionModal } from '../../sessions/SessionModal';
import { WebsiteControls } from '../../WebsiteControls';
import { ErrorFilters, ErrorStats, useErrorFilters, useErrorQuery } from '../ErrorShared';

export function ErrorIssuePage({ websiteId, issueId }: { websiteId: string; issueId: string }) {
  const t = useTranslations('errorTracking');
  const filters = useErrorFilters();
  const issue = useErrorQuery(websiteId, `/${issueId}`, filters);
  const events = useErrorQuery(websiteId, `/${issueId}/events`, filters);
  const { query, renderUrl, updateParams } = useNavigation();
  const { formatTimezoneDate } = useTimezone();
  const { formatValue } = useFormat();
  const eventId = events.data?.data.some(row => row.id === query.occurrence)
    ? query.occurrence
    : events.data?.data[0]?.id;
  const occurrence = useErrorQuery(websiteId, `/${issueId}/events/${eventId}`, {}, !!eventId);
  const { patch, useMutation } = useApi();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (status: string) => patch(`/websites/${websiteId}/errors/${issueId}`, { status }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['errors', websiteId] }),
  });
  const event = occurrence.data;

  return (
    <Stack direction="column" gap={1.5}>
      <div style={{ display: 'flex', marginTop: 24 }}>
        <Link
          href={renderUrl(`/websites/${websiteId}/errors`, {
            page: undefined,
            occurrence: undefined,
          })}
        >
          <IconLabel icon={<ArrowLeft />} label={t('title')} />
        </Link>
      </div>
      <LoadingPanel
        data={issue.data}
        isLoading={issue.isLoading}
        error={issue.error}
        minHeight="300px"
      >
        {issue.data && (
          <Stack direction="column" gap={1.5}>
            <PageHeader
              title={issue.data.title}
              titleSuffix={
                <Badge
                  variant={
                    issue.data.status === 'resolved'
                      ? 'good'
                      : issue.data.status === 'ignored'
                        ? 'gray'
                        : 'warning'
                  }
                >
                  {t(issue.data.status)}
                </Badge>
              }
            >
              <Stack gap={1} alignItems="center" justifyContent="flex-end" wrap="wrap">
                {issue.data.canUpdate &&
                  ['unresolved', 'resolved', 'ignored']
                    .filter(status => status !== issue.data.status)
                    .map(status => (
                      <Button
                        key={status}
                        disabled={mutation.isPending}
                        onClick={() => mutation.mutate(status)}
                      >
                        {t(`action-${status}`)}
                      </Button>
                    ))}
              </Stack>
            </PageHeader>
            {mutation.error && <ErrorMessage />}
            <WebsiteControls websiteId={websiteId} allowFilter={false} />
            <ErrorStats data={issue.data} {...filters} />
          </Stack>
        )}
      </LoadingPanel>
      <Panel title={t('occurrences')}>
        <ErrorFilters websiteId={websiteId} issueId={issueId} />
        <DataGrid query={events} allowSearch searchWidth={280} autoFocus={false}>
          {({ data }) => (
            <RecordsTable
              data={data}
              getRowId={row => row.id}
              columns={[
                {
                  id: 'createdAt',
                  label: t('time'),
                  render: row => (
                    <Link
                      href={updateParams({ occurrence: row.id })}
                      scroll={false}
                      aria-current={row.id === eventId ? 'true' : undefined}
                    >
                      <Text weight={row.id === eventId ? 'bold' : undefined}>
                        {formatTimezoneDate(row.createdAt, 'PPpp')}
                      </Text>
                    </Link>
                  ),
                },
                {
                  id: 'urlPath',
                  label: t('urlPath'),
                  width: '2fr',
                  render: row => (
                    <span style={{ overflowWrap: 'anywhere' }}>
                      <Text>{row.urlPath}</Text>
                    </span>
                  ),
                },
                ...['release', 'environment'].map(key => ({
                  id: key,
                  label: t(key),
                  render: row => row[key] || '—',
                })),
                {
                  id: 'browser',
                  label: t('browser'),
                  render: row =>
                    row.browser ? (
                      <TypeIcon type="browser" value={row.browser}>
                        {formatValue(row.browser, 'browser')}
                      </TypeIcon>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
          )}
        </DataGrid>
      </Panel>
      {eventId && (
        <LoadingPanel
          data={event}
          isLoading={occurrence.isLoading}
          error={occurrence.error}
          minHeight="200px"
        >
          {event && (
            <Panel title={t('details')}>
              <Stack gap={1.5} alignItems="center" wrap="wrap">
                <Link href={updateParams({ session: event.sessionId })}>{t('viewSession')}</Link>
                {event.replayId ? (
                  <Link
                    href={renderUrl(`/websites/${websiteId}/replays/${event.replayId}`, {
                      occurrence: undefined,
                    })}
                  >
                    {t('viewReplay')}
                  </Link>
                ) : (
                  <Text color="secondary">{t('noReplay')}</Text>
                )}
              </Stack>
              <Stack direction="column" gap={0.5}>
                <Text weight="medium">{t('urlPath')}</Text>
                <span style={{ overflowWrap: 'anywhere' }}>
                  <Text>{event.urlPath || '—'}</Text>
                </span>
              </Stack>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))',
                  gap: 12,
                }}
              >
                {['release', 'environment'].map(key => (
                  <Stack direction="column" gap={0.5} key={key}>
                    <Text weight="medium">{t(key)}</Text>
                    <span style={{ overflowWrap: 'anywhere' }}>
                      <Text>{event[key] || '—'}</Text>
                    </span>
                  </Stack>
                ))}
                {(['browser', 'os', 'device'] as const).map(key => (
                  <Stack direction="column" gap={0.5} key={key}>
                    <Text weight="medium">{t(key)}</Text>
                    {event[key] ? (
                      <TypeIcon type={key} value={event[key]}>
                        <Text>{formatValue(event[key], key)}</Text>
                      </TypeIcon>
                    ) : (
                      <Text>—</Text>
                    )}
                  </Stack>
                ))}
                <Stack direction="column" gap={0.5}>
                  <Text weight="medium">{t('capture')}</Text>
                  <Text>{event.handled ? t('handled') : t('unhandled')}</Text>
                </Stack>
              </div>
              <span style={{ overflowWrap: 'anywhere' }}>
                <Text weight="bold">
                  {event.name}: {event.message}
                </Text>
              </span>
              <code style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {event.stack || t('noStack')}
              </code>
              {Object.keys(event.tags).length > 0 && (
                <Stack direction="column" gap={1}>
                  <Text weight="medium">{t('tags')}</Text>
                  <code style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {JSON.stringify(event.tags, null, 2)}
                  </code>
                </Stack>
              )}
            </Panel>
          )}
        </LoadingPanel>
      )}
      <SessionModal websiteId={websiteId} />
    </Stack>
  );
}
