import { Button, Stack, Text, Toggletip } from '@grafana/ui';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useMessages, useMobile, useSessionActivityQuery, useTimezone } from '@/components/hooks';
import { Eye } from '@/components/icons';
import { EventData } from '@/components/metrics/EventData';
import { Lightning } from '@/components/svg';

export function SessionActivity({
  websiteId,
  sessionId,
  startDate,
  endDate,
  distinctId,
}: {
  websiteId: string;
  sessionId: string;
  startDate: Date;
  endDate: Date;
  distinctId?: string;
}) {
  const { t, labels } = useMessages();
  const { formatTimezoneDate } = useTimezone();
  const { data, isLoading, error } = useSessionActivityQuery(
    websiteId,
    sessionId,
    startDate,
    endDate,
    distinctId,
  );
  const { isMobile } = useMobile();
  let lastDay = null;

  const renderLink = (label: string, hostname: string) => {
    return (
      <a
        href={`//${hostname}${label}`}
        style={{ fontWeight: 'bold' }}
        target="_blank"
        rel="noreferrer noopener"
      >
        {label}
      </a>
    );
  };

  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      <Stack direction="column" gap={1.5}>
        {data?.map(({ eventId, createdAt, urlPath, eventName, visitId, hostname, hasData }) => {
          const day = formatTimezoneDate(createdAt, 'PPPP');
          const showHeader = lastDay !== day;
          lastDay = day;

          return (
            <Stack key={eventId} direction="column" gap={1.5}>
              {showHeader && (
                <Text element="h2" variant="h4">
                  {day}
                </Text>
              )}
              <Stack
                alignItems="center"
                gap={isMobile ? 1 : 3}
                minHeight="40px"
                minWidth={0}
                wrap={isMobile}
              >
                <Stack alignItems="center">
                  <span
                    aria-hidden
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: visitId ? `#${visitId.substring(0, 6)}` : 'currentColor',
                    }}
                  />
                  <span style={{ whiteSpace: 'nowrap' }}>
                    {formatTimezoneDate(createdAt, 'pp')}
                  </span>
                </Stack>
                <Stack alignItems="center" minWidth={0}>
                  {eventName ? (
                    <Lightning width={16} height={16} aria-hidden />
                  ) : (
                    <Eye size={16} aria-hidden />
                  )}
                  <span style={{ whiteSpace: 'nowrap' }}>
                    {eventName ? t(labels.triggeredEvent) : t(labels.viewedPage)}
                  </span>
                  <strong
                    title={eventName || urlPath}
                    style={{
                      minWidth: 0,
                      maxWidth: isMobile ? '400px' : '600px',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {eventName || renderLink(urlPath, hostname)}
                  </strong>
                  {hasData > 0 && (
                    <Toggletip
                      placement="right"
                      title={t(labels.eventData)}
                      content={<EventData websiteId={websiteId} eventId={eventId} />}
                    >
                      <Button
                        variant="secondary"
                        fill="text"
                        icon="file-alt"
                        aria-label={t(labels.eventData)}
                      />
                    </Toggletip>
                  )}
                </Stack>
              </Stack>
            </Stack>
          );
        })}
      </Stack>
    </LoadingPanel>
  );
}
