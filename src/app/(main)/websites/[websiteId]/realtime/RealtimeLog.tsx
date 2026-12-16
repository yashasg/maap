import { Box, Input, Stack, Text, useTheme2 } from '@grafana/ui';
import { useMemo, useState } from 'react';
import { List, type RowComponentProps } from 'react-window';
import { SessionModal } from '@/app/(main)/websites/[websiteId]/sessions/SessionModal';
import { Avatar } from '@/components/common/Avatar';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import {
  useCountryNames,
  useLocale,
  useMessages,
  useMobile,
  useNavigation,
  useTimezone,
  useWebsite,
} from '@/components/hooks';
import { useFormat } from '@/components/hooks/useFormat';
import { Eye, User } from '@/components/icons';
import { FilterButtons } from '@/components/input/FilterButtons';
import { Lightning } from '@/components/svg';
import { OS_NAMES } from '@/lib/constants';

const TYPE_ALL = 'all';
const TYPE_PAGEVIEW = 'pageview';
const TYPE_SESSION = 'session';
const TYPE_EVENT = 'event';
const MAX_LIST_HEIGHT = 500;
const ROW_HEIGHT = 50;
const ACTIVE_THRESHOLD_MINUTES = 5;

const icons = {
  [TYPE_PAGEVIEW]: <Eye />,
  [TYPE_SESSION]: <User />,
  [TYPE_EVENT]: <Lightning />,
};

export function RealtimeLog({ data }: { data: any }) {
  const website = useWebsite();
  const theme = useTheme2();
  const [search, setSearch] = useState('');
  const { t, labels, messages } = useMessages();
  const { formatValue } = useFormat();
  const { locale } = useLocale();
  const { formatTimezoneDate } = useTimezone();
  const { countryNames } = useCountryNames(locale);
  const [filter, setFilter] = useState(TYPE_ALL);
  const { updateParams } = useNavigation();
  const { isPhone } = useMobile();

  const activeSessions = useMemo(() => {
    const active = new Set<string>();

    if (!data?.events) {
      return active;
    }

    const now = data.timestamp;
    const threshold = ACTIVE_THRESHOLD_MINUTES * 60 * 1000;
    const latestBySession = new Map<string, number>();

    for (const event of data.events) {
      if (!event?.sessionId || !event?.createdAt) {
        continue;
      }

      const time = new Date(event.createdAt).getTime();

      if (Number.isNaN(time)) {
        continue;
      }

      const prev = latestBySession.get(event.sessionId);

      if (prev === undefined || time > prev) {
        latestBySession.set(event.sessionId, time);
      }
    }

    for (const [sessionId, time] of latestBySession) {
      if (now - time <= threshold) {
        active.add(sessionId);
      }
    }

    return active;
  }, [data]);

  const buttons = [
    {
      label: t(labels.all),
      id: TYPE_ALL,
    },
    {
      label: t(labels.views),
      id: TYPE_PAGEVIEW,
    },
    {
      label: t(labels.visitors),
      id: TYPE_SESSION,
    },
    {
      label: t(labels.events),
      id: TYPE_EVENT,
    },
  ];

  const getTime = ({ createdAt, firstAt }) => formatTimezoneDate(firstAt || createdAt, 'pp');

  const getIcon = ({ __type }) => icons[__type];

  const getDetail = (log: {
    __type: string;
    eventName: string;
    urlPath: string;
    browser: string;
    os: string;
    country: string;
    device: string;
    hostname: string;
  }) => {
    const { __type, eventName, urlPath, browser, os, country, device, hostname } = log;

    if (__type === TYPE_EVENT) {
      return t.rich(messages.eventLog, {
        event: eventName || t(labels.unknown),
        url: urlPath,
        b: chunks => <b>{chunks}</b>,
        a: chunks => (
          <a
            href={`//${hostname}${urlPath}`}
            style={{ fontWeight: 'bold' }}
            target="_blank"
            rel="noreferrer noopener"
          >
            {chunks}
          </a>
        ),
      });
    }

    if (__type === TYPE_PAGEVIEW) {
      return (
        <a
          href={`//${hostname}${urlPath}`}
          style={{ fontWeight: 'bold' }}
          target="_blank"
          rel="noreferrer noopener"
        >
          {urlPath}
        </a>
      );
    }

    if (__type === TYPE_SESSION) {
      return t.rich(messages.visitorLog, {
        country: countryNames[country] || t(labels.unknown),
        browser: formatValue(browser, 'browser'),
        os: OS_NAMES[os] || os,
        device: formatValue(device, 'device'),
        b: chunks => <b>{chunks}</b>,
      });
    }
  };

  const TableRow = ({
    index,
    style,
    logs,
    activeSessions,
  }: RowComponentProps<{ logs: any[]; activeSessions: Set<string> }>) => {
    const row = logs[index];
    const isActive = activeSessions?.has(row.sessionId);
    return (
      <div style={{ display: 'flex', gap: 12, ...style, minWidth: 0, alignItems: 'center' }}>
        <Stack gap={0} minWidth="30px">
          <Link href={updateParams({ session: row.sessionId })}>
            <Box display="flex" gap={0} position="relative">
              <Avatar seed={row.sessionId} size={32} />
              {isActive && (
                <span
                  role="img"
                  title={t(labels.online)}
                  aria-label={t(labels.online)}
                  data-testid="realtime-active-indicator"
                  style={{
                    position: 'absolute',
                    right: -2,
                    bottom: -2,
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: theme.colors.success.main,
                    border: `2px solid ${theme.colors.background.primary}`,
                  }}
                />
              )}
            </Box>
          </Link>
        </Stack>
        <Stack gap={0} minWidth="100px">
          <span style={{ whiteSpace: 'nowrap' }}>{getTime(row)}</span>
        </Stack>
        <IconLabel icon={getIcon(row)} style={{ minWidth: 0, flex: 1 }}>
          <Text truncate>{getDetail(row)}</Text>
        </IconLabel>
      </div>
    );
  };

  const logs = useMemo(() => {
    if (!data) {
      return [];
    }

    let logs = data.events;

    if (search) {
      logs = logs.filter(({ eventName, urlPath, browser, os, country, device }) => {
        return [
          eventName,
          urlPath,
          os,
          formatValue(browser, 'browser'),
          formatValue(country, 'country'),
          formatValue(device, 'device'),
        ]
          .filter(n => n)
          .map(n => n.toLowerCase())
          .join('')
          .includes(search.toLowerCase());
      });
    }

    if (filter !== TYPE_ALL) {
      return logs.filter(({ __type }) => __type === filter);
    }

    return logs;
  }, [data, filter, formatValue, search]);

  const listHeight = Math.min(logs.length * ROW_HEIGHT, MAX_LIST_HEIGHT);

  return (
    <Stack direction="column" gap={1.5}>
      <Text element="h2" variant="h5">
        {t(labels.activity)}
      </Text>
      {isPhone ? (
        <>
          <div style={{ display: 'flex', marginBottom: 4 }}>
            <div style={{ width: '100%', maxWidth: '28rem' }}>
              <Input
                type="search"
                aria-label={t(labels.search)}
                value={search}
                onChange={e => setSearch(e.currentTarget.value)}
                placeholder={t(labels.search)}
              />
            </div>
          </div>
          <Stack gap={0}>
            <FilterButtons items={buttons} value={filter} onChange={setFilter} />
          </Stack>
        </>
      ) : (
        <Stack gap={2} alignItems="center" justifyContent="space-between">
          <div style={{ width: '100%', maxWidth: '28rem' }}>
            <Input
              type="search"
              aria-label={t(labels.search)}
              value={search}
              onChange={e => setSearch(e.currentTarget.value)}
              placeholder={t(labels.search)}
            />
          </div>
          <FilterButtons items={buttons} value={filter} onChange={setFilter} />
        </Stack>
      )}

      <Stack direction="column" gap={1.5}>
        {logs?.length === 0 && <Empty />}
        {logs.length > 0 && (
          <List
            rowComponent={TableRow}
            rowCount={logs.length}
            rowHeight={ROW_HEIGHT}
            rowProps={{ logs, activeSessions }}
            defaultHeight={listHeight}
            style={{ width: '100%', height: listHeight }}
          />
        )}
      </Stack>
      <SessionModal websiteId={website.id} />
    </Stack>
  );
}
