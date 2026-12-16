'use client';
import { Box, Field, Input, Stack } from '@grafana/ui';
import { Avatar } from '@/components/common/Avatar';
import { CopyButton } from '@/components/common/CopyButton';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { ReportTabs } from '@/components/common/ReportTabs';
import {
  useConfig,
  useMessages,
  useMobile,
  useNavigation,
  useWebsiteSessionQuery,
} from '@/components/hooks';
import { SessionActivity } from './SessionActivity';
import { SessionData } from './SessionData';
import { SessionDeleteButton } from './SessionDeleteButton';
import { SessionInfo } from './SessionInfo';
import { SessionReplaysDataTable } from './SessionReplaysDataTable';
import { SessionStats } from './SessionStats';

export function SessionProfile({
  websiteId,
  sessionId,
  showReplays = true,
  onClose,
}: {
  websiteId: string;
  sessionId: string;
  showReplays?: boolean;
  onClose?: () => void;
}) {
  const { data, isLoading, error } = useWebsiteSessionQuery(websiteId, sessionId);
  const config = useConfig();
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const showDeleteButton = Boolean(
    !isSharePage && config?.sessionDeletionEnabled && data?.canDelete,
  );

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      loadingIcon="spinner"
      loadingPlacement="absolute"
    >
      {data && (
        <Box
          display="flex"
          direction="column"
          gap={1.5}
          width="100%"
          minWidth="0"
          position="relative"
        >
          {onClose && showDeleteButton && (
            <div style={{ position: 'absolute', top: 0, insetInlineEnd: 0, zIndex: 1 }}>
              <SessionDeleteButton websiteId={websiteId} sessionId={sessionId} onSave={onClose} />
            </div>
          )}
          <Stack direction="column" gap={3} width="100%" minWidth="0">
            <div
              style={{
                display: 'flex',
                gap: 24,
                flexWrap: isMobile ? 'wrap' : 'nowrap',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Avatar seed={data?.id} size={isMobile ? 80 : 128} />
              <Stack
                direction="column"
                gap={0}
                width={isMobile ? '100%' : '360px'}
                minWidth="0"
                maxWidth="360px"
              >
                <Field label="ID" noMargin>
                  <Input
                    value={data.id}
                    readOnly
                    suffix={<CopyButton value={data.id} label={t(labels.copy)} />}
                  />
                </Field>
              </Stack>
            </div>
            <SessionStats data={data} />
            <SessionInfo data={data} />

            <ReportTabs
              aria-label={t(labels.session)}
              items={[
                {
                  id: 'activity',
                  label: t(labels.activity),
                  content: (
                    <SessionActivity
                      websiteId={websiteId}
                      sessionId={sessionId}
                      startDate={data?.firstAt}
                      endDate={data?.lastAt}
                      distinctId={data?.distinctId}
                    />
                  ),
                },
                {
                  id: 'properties',
                  label: t(labels.properties),
                  content: <SessionData sessionId={sessionId} websiteId={websiteId} />,
                },
                ...(showReplays
                  ? [
                      {
                        id: 'replays',
                        label: t(labels.replays),
                        content: (
                          <SessionReplaysDataTable websiteId={websiteId} sessionId={sessionId} />
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </Stack>
        </Box>
      )}
    </LoadingPanel>
  );
}
