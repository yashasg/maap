'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useApi } from '@/components/hooks/useApi';
import { useModified } from '@/components/hooks/useModified';

const CARD_METRICS_BATCH_SIZE = 20;
const MOVE_CONCURRENCY = 4;

export type WorkspaceFolder = {
  id: string;
  name: string;
};

export type WorkspaceFolderAssignment = {
  websiteId: string;
  folderId: string;
};

export type WorkspaceMove = {
  websiteId: string;
  folderId: string | null;
};

export type WorkspaceCardMetric = {
  websiteId: string;
  users: number | null;
  errors: number | null;
};

// The paged app list includes the URL search in both its results and its count.
export function useWorkspaceAppCount(userId: string, teamId: string | undefined, enabled: boolean) {
  const { get, useQuery } = useApi();
  const { modified } = useModified('websites');

  return useQuery<number>({
    queryKey: ['workspace-app-count', { userId, teamId, modified }],
    queryFn: async () => {
      const path = teamId ? `/teams/${teamId}/websites` : `/users/${userId}/websites`;
      return (await get(path, { pageSize: 1 })).count;
    },
    enabled,
  });
}

export function useWorkspaceFolders(teamId?: string) {
  const { get, post, put, useMutation, useQuery } = useApi();
  const queryClient = useQueryClient();
  const queryKey = ['workspace-folders', { teamId }];
  const query = useQuery<{
    folders: WorkspaceFolder[];
    assignments: WorkspaceFolderAssignment[];
  }>({
    queryKey,
    queryFn: () => get('/workspace-folders', teamId ? { teamId } : {}),
  });

  const createFolder = useMutation({
    mutationFn: (name: string) =>
      post('/workspace-folders', {
        ...(teamId ? { teamId } : {}),
        name,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  async function moveWebsites(moves: WorkspaceMove[]) {
    const queue = moves.values();
    const failed = new Set<string>();
    async function worker() {
      for (const { websiteId, folderId } of queue) {
        try {
          await put('/workspace-folders', { ...(teamId ? { teamId } : {}), websiteId, folderId });
        } catch {
          failed.add(websiteId);
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(moves.length, MOVE_CONCURRENCY) }, worker));
    await queryClient.invalidateQueries({ queryKey });
    return moves.filter(move => failed.has(move.websiteId));
  }

  return {
    ...query,
    folders: query.data?.folders ?? [],
    assignments: query.data?.assignments ?? [],
    createFolder,
    moveWebsites,
  };
}

export function useWorkspaceCardMetrics({
  websiteIds,
  startAt,
  endAt,
  testMode,
  teamId,
}: {
  websiteIds: string[];
  startAt: number;
  endAt: number;
  testMode: boolean;
  teamId?: string;
}) {
  const { post, useQuery } = useApi();

  return useQuery<{ data: WorkspaceCardMetric[] }>({
    queryKey: [
      'workspace-card-metrics',
      { websiteIds: [...websiteIds].sort(), startAt, endAt, testMode, teamId },
    ],
    queryFn: async () => {
      const batches = Array.from(
        { length: Math.ceil(websiteIds.length / CARD_METRICS_BATCH_SIZE) },
        (_, index) =>
          websiteIds.slice(index * CARD_METRICS_BATCH_SIZE, (index + 1) * CARD_METRICS_BATCH_SIZE),
      );
      const responses = await Promise.all(
        batches.map(batch =>
          post('/websites/card-metrics', {
            websiteIds: batch,
            startAt,
            endAt,
            testMode,
            ...(teamId ? { teamId } : {}),
          }),
        ),
      );

      return {
        data: responses.flatMap(response => response.data ?? []),
      };
    },
    enabled:
      websiteIds.length > 0 &&
      Number.isFinite(startAt) &&
      Number.isFinite(endAt) &&
      endAt >= startAt,
  });
}

export function useWorkspaceHeartbeat() {
  const { get, useQuery } = useApi();

  return useQuery<{ ok: boolean }>({
    queryKey: ['heartbeat'],
    queryFn: () => get('/heartbeat'),
    retry: 1,
    refetchInterval: 60_000,
  });
}
