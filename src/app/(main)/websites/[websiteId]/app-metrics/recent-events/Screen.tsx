'use client';

import { Box, Button, Grid, Modal, Stack, Text, Toggletip } from '@grafana/ui';
import { useId, useState } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { DateDistance } from '@/components/common/DateDistance';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import { PageHeader } from '@/components/common/PageHeader';
import { RecordsTable, type RecordsTableProps } from '@/components/common/RecordsTable';
import { TypeIcon } from '@/components/common/TypeIcon';
import {
  useFormat,
  useLocale,
  useMessages,
  useMobile,
  useNavigation,
  useWebsiteEventsQuery,
} from '@/components/hooks';
import { AlertTriangle, Eye } from '@/components/icons';
import { FilterButtons } from '@/components/input/FilterButtons';
import { EventData } from '@/components/metrics/EventData';
import { Lightning } from '@/components/svg';
import type { WebsiteEvent } from '@/lib/types';
import styles from '../AppReports.module.css';

type EventView = 'all' | 'views' | 'events';

export default function RecentEventsScreen({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { router, updateParams, searchParams } = useNavigation();
  const [view, setView] = useState<EventView>('all');
  const query = useWebsiteEventsQuery(websiteId, { view });
  const status = query.error && 'status' in query.error ? query.error.status : undefined;
  const canKeepResults =
    query.data && !query.isPlaceholderData && (!status || Number(status) >= 500);

  const { locale, messages } = useLocale();
  const headerText = (key: 'recent-events' | 'recent-events-description') => {
    const text = t(`appReportsNav.${key}`);
    return locale !== 'en-US' && text === messages['en-US'].appReportsNav[key] ? (
      <span lang="en">{text}</span>
    ) : (
      text
    );
  };

  const filters = [
    { id: 'all', label: t(labels.all) },
    { id: 'views', label: t(labels.views) },
    { id: 'events', label: t(labels.events) },
  ];

  const handleViewChange = (nextView: string) => {
    setView(nextView as EventView);
    router.push(updateParams({ page: 1 }));
  };

  return (
    <div className={styles.recentEvents}>
      <PageHeader
        title={headerText('recent-events')}
        description={headerText('recent-events-description')}
        showBorder={false}
      />

      {query.error && !canKeepResults ? (
        <Box
          role="alert"
          display="flex"
          direction="column"
          gap={2}
          alignItems="center"
          justifyContent="center"
          minHeight="300px"
          borderColor="weak"
          borderStyle="solid"
          borderRadius="md"
          padding={3}
        >
          <AlertTriangle size={24} aria-hidden />
          <Text element="h2" variant="h5">
            {t('appReportsNav.events-error')}
          </Text>
          <span style={{ maxWidth: '65ch' }}>
            <Text color="secondary" textAlignment="center">
              {status === 401 || status === 403
                ? t('appReportsNav.events-denied')
                : t('appReportsNav.events-recovery')}
            </Text>
          </span>
          <Button disabled={query.isFetching} onClick={() => query.refetch()}>
            {query.isFetching ? t('appReportsNav.refreshing') : t('workspaceHome.try-again')}
          </Button>
        </Box>
      ) : (
        <DataGrid
          query={query}
          staleMessage={t('appReportsNav.events-stale')}
          allowSearch
          autoFocus={false}
          allowPaging
          renderActions={() => (
            <Stack gap={1.5} alignItems="center" wrap="wrap">
              <FilterButtons
                className={styles.eventFilters}
                items={filters}
                value={view}
                onChange={handleViewChange}
              />
              <Button
                icon="sync"
                variant="secondary"
                fill="text"
                disabled={query.isFetching}
                onClick={() => query.refetch()}
              >
                {query.isFetching ? t('appReportsNav.refreshing') : t(labels.refresh)}
              </Button>
            </Stack>
          )}
          renderEmpty={() => <Empty message={t('appReportsNav.events-empty')} />}
        >
          {({ data }) => (
            <RecentEventsTable key={`${websiteId}:${view}:${searchParams}`} data={data} />
          )}
        </DataGrid>
      )}
    </div>
  );
}

function RecentEventsTable(props: Omit<RecordsTableProps<WebsiteEvent>, 'columns'>) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const { isMobile } = useMobile();
  const triggerId = useId();
  const [inspection, setInspection] = useState<{ id: string; modal: boolean }>();
  const inspected = inspection && props.data.find(row => row.id === inspection.id);
  if (inspection && !inspected) setInspection(undefined);

  // An open modal belongs to the feed, not the card that rotation can replace.
  const modal = inspected && (isMobile || inspection.modal) ? inspected : null;
  const nameOf = (row: WebsiteEvent) => row.eventName || row.urlPath || t(labels.unknown);
  const detailsLabel = (row: WebsiteEvent) =>
    t('appReportsNav.event-details', { name: nameOf(row) });

  function renderInspect(row: WebsiteEvent) {
    const button = (
      <Button
        id={inspected === row ? triggerId : undefined}
        variant="secondary"
        fill="text"
        icon="file-alt"
        aria-haspopup="dialog"
        onClick={isMobile ? () => setInspection({ id: row.id, modal: true }) : undefined}
      >
        {t('appReportsNav.inspect-event')}
      </Button>
    );

    if (isMobile) return button;

    return (
      <Toggletip
        placement="left"
        show={inspected === row && !modal}
        onOpen={() => setInspection({ id: row.id, modal: false })}
        onClose={() => setInspection(undefined)}
        content={
          <div role="dialog" aria-label={detailsLabel(row)} className={styles.eventTip}>
            <EventDetails event={row} title={nameOf(row)} />
          </div>
        }
      >
        {button}
      </Toggletip>
    );
  }

  const table = (
    <RecordsTable
      {...props}
      getRowId={row => row.id}
      columns={[
        {
          id: 'event',
          label: t(labels.event),
          width: 'minmax(220px, 2fr)',
          render: (row: WebsiteEvent) => {
            const name = nameOf(row);

            return (
              <div style={{ display: 'flex', gap: 8, minWidth: 0, alignItems: 'center' }}>
                <IconLabel
                  icon={row.eventName ? <Lightning /> : <Eye />}
                  label={row.eventName ? t(labels.triggeredEvent) : t(labels.viewedPage)}
                  labelProps={{ wrap: 'nowrap' }}
                />
                <span style={{ display: 'flex', minWidth: 0 }}>
                  <Text weight="bold" title={name} truncate>
                    {name}
                  </Text>
                </span>
              </div>
            );
          },
        },
        {
          id: 'location',
          label: t(labels.location),
          width: 'minmax(140px, 1fr)',
          render: (row: WebsiteEvent) => (
            <TypeIcon type="country" value={row.country}>
              {row.city ? `${row.city}, ` : ''}
              {formatValue(row.country, 'country')}
            </TypeIcon>
          ),
        },
        {
          id: 'environment',
          label: t(labels.environment),
          width: 'minmax(150px, 1fr)',
          render: (row: WebsiteEvent) => (
            <Stack direction="column" gap={0.5} minWidth="0">
              <TypeIcon type="os" value={row.os}>
                {formatValue(row.os, 'os')}
              </TypeIcon>
              <Text
                color="secondary"
                variant="bodySmall"
                title={`${formatValue(row.device, 'device')} · ${formatValue(row.browser, 'browser')}`}
                truncate
              >
                {formatValue(row.device, 'device')} · {formatValue(row.browser, 'browser')}
              </Text>
            </Stack>
          ),
        },
        {
          id: 'created',
          width: '140px',
          label: t(labels.created),
          render: (row: WebsiteEvent) => <DateDistance date={new Date(row.createdAt)} />,
        },
        {
          id: 'inspect',
          ariaLabel: t(labels.viewDetails),
          align: 'end',
          width: 'max-content',
          render: renderInspect,
        },
      ]}
    />
  );

  return (
    <>
      {table}
      {modal && (
        <Modal
          isOpen
          title={<Text variant="h5">{t(labels.viewDetails)}</Text>}
          ariaLabel={detailsLabel(modal)}
          onDismiss={() => {
            const trigger = document.getElementById(triggerId);
            setInspection(undefined);
            queueMicrotask(() => trigger?.focus());
          }}
          className={styles.eventModal}
        >
          <EventDetails event={modal} title={nameOf(modal)} />
        </Modal>
      )}
    </>
  );
}

function EventDetails({ event, title }: { event: WebsiteEvent; title: string }) {
  const { formatValue } = useFormat();
  const { t, labels } = useMessages();

  const path = event.hostname
    ? `${event.hostname}${event.urlPath || ''}${event.urlQuery ? `?${event.urlQuery}` : ''}`
    : event.urlPath;

  return (
    <Stack direction="column" gap={2.5} minWidth="0">
      <Stack direction="column" gap={1} minWidth="0">
        <h2 dir="auto" style={{ overflowWrap: 'anywhere' }}>
          {title}
        </h2>
        <Stack gap={1} alignItems="center" wrap="wrap">
          <Text color="secondary" variant="bodySmall">
            {t(event.eventName ? 'appReportsNav.app-event' : 'appReportsNav.page-view')}
          </Text>
          <DateDistance date={new Date(event.createdAt)} />
        </Stack>
      </Stack>

      <Grid columns={{ xs: 1, sm: 2 }} gap={2}>
        <Detail
          label={t(labels.location)}
          value={[event.city, formatValue(event.country, 'country')].filter(Boolean).join(', ')}
        />
        <Detail label={t('errorTracking.os')} value={formatValue(event.os, 'os')} />
        <Detail label={t(labels.device)} value={formatValue(event.device, 'device')} />
        <Detail label={t(labels.browser)} value={formatValue(event.browser, 'browser')} />
        {event.referrerDomain && <Detail label={t(labels.referrer)} value={event.referrerDomain} />}
      </Grid>
      {path && <Detail label={t(labels.path)} value={path} />}

      {!!event.hasData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 16 }}>
          <Text element="h2" variant="h5">
            {t(labels.properties)}
          </Text>
          <EventData websiteId={event.websiteId} eventId={event.id} />
        </div>
      )}
    </Stack>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="column" gap={0.5} minWidth="0">
      <Text weight="medium">{label}</Text>
      <span style={{ overflowWrap: 'anywhere' }}>
        <Text>
          <bdi>{value}</bdi>
        </Text>
      </span>
    </Stack>
  );
}
