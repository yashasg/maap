'use client';

import { type UseQueryResult, useQueries, useQueryClient } from '@tanstack/react-query';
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

function combineCardMetrics(queries: UseQueryResult<WorkspaceCardMetric[]>[]) {
  const successful = queries.filter(query => query.isSuccess);
  const failed = queries.filter(query => query.isError);
  return {
    data: successful.length ? { data: successful.flatMap(query => query.data) } : undefined,
    isPending: queries.every(query => query.isPending),
    isFetching: queries.some(query => query.isFetching),
    isError: failed.length > 0,
    refetch: () => Promise.all(failed.map(query => query.refetch())),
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
  const { post } = useApi();
  const ids =
    Number.isFinite(startAt) && Number.isFinite(endAt) && endAt >= startAt
      ? [...websiteIds].sort()
      : [];

  return useQueries({
    queries: Array.from({ length: Math.ceil(ids.length / CARD_METRICS_BATCH_SIZE) }, (_, index) => {
      const body = {
        websiteIds: ids.slice(
          index * CARD_METRICS_BATCH_SIZE,
          (index + 1) * CARD_METRICS_BATCH_SIZE,
        ),
        startAt,
        endAt,
        testMode,
        ...(teamId ? { teamId } : {}),
      };
      return {
        queryKey: ['workspace-card-metrics', body],
        queryFn: async (): Promise<WorkspaceCardMetric[]> =>
          (await post('/websites/card-metrics', body)).data,
      };
    }),
    combine: combineCardMetrics,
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
