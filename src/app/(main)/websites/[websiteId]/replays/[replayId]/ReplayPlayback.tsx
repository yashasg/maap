'use client';
import { Button, Stack, Text, Toggletip } from '@grafana/ui';
import { Bookmark, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SessionInfo } from '@/app/(main)/websites/[websiteId]/sessions/SessionInfo';
import { Avatar } from '@/components/common/Avatar';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import {
  useMessages,
  useMobile,
  useNavigation,
  useReplayQuery,
  useReplaySavedQuery,
  useUpdateQuery,
  useWebsiteSessionQuery,
} from '@/components/hooks';
import { touch } from '@/components/hooks/useModified';
import { getReplayViewport } from '@/lib/replay';
import { type ReplaySource, useReplays } from '@/store/replays';
import { ReplayPlayer } from './ReplayPlayer';
import { ReplaySaveForm } from './ReplaySaveForm';

type ReplayOrientation = 'portrait' | 'landscape';

export function ReplayPlayback({
  websiteId,
  replayId,
  showSessionInfo = true,
  replaySource,
  onClose,
  onReplayStateChange,
}: {
  websiteId: string;
  replayId: string;
  showSessionInfo?: boolean;
  replaySource?: ReplaySource;
  onClose?: () => void;
  onReplayStateChange?: (orientation: ReplayOrientation | null) => void;
}) {
  const { data: replay, isLoading, error } = useReplayQuery(websiteId, replayId);
  const { data: replaySaved } = useReplaySavedQuery(websiteId, replayId);
  const { data: session } = useWebsiteSessionQuery(websiteId, replay?.sessionId);
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const { router, updateParams } = useNavigation();
  const [savedState, setSavedState] = useState<{ replayId: string; isSaved: boolean } | null>(null);
  const [savingReplay, setSavingReplay] = useState<string | null>(null);
  const { mutate } = useUpdateQuery(`/websites/${websiteId}/replays/saved/${replayId}`);
  const replays = useReplays(state => state.replays);
  const replayWebsiteId = useReplays(state => state.websiteId);
  const storedReplaySource = useReplays(state => state.source);
  const getReplayId = (r: any) => r.visitId || r.id;

  const navigationReplays =
    replayWebsiteId === websiteId && storedReplaySource === replaySource ? replays : [];
  const currentIndex = navigationReplays.findIndex(r => getReplayId(r) === replayId);
  const prevReplay = currentIndex > 0 ? navigationReplays[currentIndex - 1] : null;
  const nextReplay =
    currentIndex !== -1 && currentIndex < navigationReplays.length - 1
      ? navigationReplays[currentIndex + 1]
      : null;

  const navigateToReplay = (id: string) => {
    router.push(updateParams({ replay: id }));
  };
  const replayViewport = useMemo(() => getReplayViewport(replay?.events), [replay?.events]);
  const replayOrientation: ReplayOrientation | null = replayViewport
    ? replayViewport.height > replayViewport.width
      ? 'portrait'
      : 'landscape'
    : replay
      ? 'landscape'
      : null;

  const saved =
    savedState?.replayId === replayId ? savedState.isSaved : (replaySaved?.isSaved ?? false);

  useEffect(() => {
    onReplayStateChange?.(replayOrientation);
  }, [replayOrientation, onReplayStateChange]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;

      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.isComposing ||
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="listbox"], [role="menu"], [role="slider"]',
        )
      ) {
        return;
      }

      if (e.key === 'ArrowLeft' && prevReplay) {
        e.preventDefault();
        navigateToReplay(getReplayId(prevReplay));
      } else if (e.key === 'ArrowRight' && nextReplay) {
        e.preventDefault();
        navigateToReplay(getReplayId(nextReplay));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [prevReplay, nextReplay, router, updateParams]);

  const handleUnsave = () => {
    setSavedState({ replayId, isSaved: false });
    mutate({ isSaved: false }, { onSuccess: () => touch('replays') });
  };

  return (
    <LoadingPanel
      data={replay}
      isLoading={isLoading}
      error={error}
      loadingIcon="spinner"
      style={{ minHeight: '400px' }}
    >
      {replay && (
        <Stack direction="column" gap={3} width="100%" minWidth={0}>
          {session && (
            <Stack justifyContent="space-between" alignItems="flex-start" gap={1.5} wrap={isMobile}>
              <Stack alignItems="center" gap={2} minWidth={0} flex="1 1 240px">
                <Avatar seed={replay.sessionId} size={48} />
                <Stack direction="column" minWidth={0} gap={0}>
                  <Text weight="bold">{t(labels.replay)}</Text>
                  <Text color="secondary">
                    {replay.eventCount} {t(labels.actions).toLowerCase()}
                  </Text>
                </Stack>
              </Stack>
              <Stack shrink={0}>
                <Button
                  aria-label={`${t(labels.previous)} ${t(labels.replay).toLowerCase()}`}
                  variant="secondary"
                  fill="text"
                  disabled={!prevReplay}
                  onClick={() => prevReplay && navigateToReplay(getReplayId(prevReplay))}
                >
                  <ChevronLeft size={16} aria-hidden />
                </Button>
                <Button
                  aria-label={`${t(labels.continue)} ${t(labels.replay).toLowerCase()}`}
                  variant="secondary"
                  fill="text"
                  disabled={!nextReplay}
                  onClick={() => nextReplay && navigateToReplay(getReplayId(nextReplay))}
                >
                  <ChevronRight size={16} aria-hidden />
                </Button>
                {saved ? (
                  <Button
                    onClick={handleUnsave}
                    variant="secondary"
                    fill="text"
                    aria-pressed
                    aria-label={t(labels.saveReplay)}
                  >
                    <Bookmark size={16} aria-hidden fill="currentColor" />
                  </Button>
                ) : (
                  <Toggletip
                    placement="bottom-end"
                    title={t(labels.saveReplay)}
                    show={savingReplay === replayId}
                    onOpen={() => setSavingReplay(replayId)}
                    onClose={() => setSavingReplay(null)}
                    content={
                      <ReplaySaveForm
                        websiteId={websiteId}
                        replayId={replayId}
                        onSave={() => {
                          setSavedState({ replayId, isSaved: true });
                          touch('replays');
                        }}
                        onClose={() => setSavingReplay(null)}
                      />
                    }
                  >
                    <Button
                      variant="secondary"
                      fill="text"
                      aria-pressed={false}
                      aria-label={t(labels.saveReplay)}
                    >
                      <Bookmark size={16} aria-hidden />
                    </Button>
                  </Toggletip>
                )}
                {onClose && (
                  <Button
                    onClick={onClose}
                    variant="secondary"
                    fill="text"
                    aria-label={t(labels.close)}
                  >
                    <X size={16} aria-hidden />
                  </Button>
                )}
              </Stack>
            </Stack>
          )}
          <ReplayPlayer events={replay.events} />
          {showSessionInfo && session && <SessionInfo data={session} />}
        </Stack>
      )}
    </LoadingPanel>
  );
}
