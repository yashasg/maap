'use client';

import { Button, Field, Input, Stack, Text } from '@grafana/ui';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { v4 as uuid } from 'uuid';
import { BoardViewBody } from '@/app/(main)/boards/[boardId]/BoardViewBody';
import { BoardProvider } from '@/app/(main)/boards/BoardProvider';
import { getComponentDefinition } from '@/app/(main)/boards/boardComponentRegistry';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { LinkButton } from '@/components/common/LinkButton';
import { Panel } from '@/components/common/Panel';
import {
  useApi,
  useLoginQuery,
  useMessages,
  useModified,
  useNavigation,
  useTeamMembersQuery,
  useWebsiteQuery,
} from '@/components/hooks';
import { FileUp, Gauge, Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { BOARD_TYPES } from '@/lib/boards';
import { ROLES } from '@/lib/constants';
import type { Board, BoardColumn, BoardParameters, BoardRow, PageResult } from '@/lib/types';
import styles from './Screen.module.css';

const IMPORT_FORMAT = 'maap-board';
const IMPORT_VERSION = 1;
const IMPORT_FILE_LIMIT = 256 * 1024;
const PAGE_SIZE = 100;

interface ImportedBoard {
  name: string;
  description: string;
  parameters: BoardParameters;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function readShortString(value: unknown, label: string, maxLength: number, required = false) {
  if (value == null && !required) {
    return '';
  }

  if (typeof value !== 'string' || (required && !value.trim()) || value.length > maxLength) {
    throw new Error(
      `${label} must be ${required ? 'a non-empty ' : 'a '}string under ${maxLength + 1} characters.`,
    );
  }

  return value.trim();
}

function sanitizeProps(
  value: unknown,
  definition: NonNullable<ReturnType<typeof getComponentDefinition>>,
) {
  if (value == null) {
    return undefined;
  }

  if (!isRecord(value)) {
    throw new Error(`Invalid configuration for ${definition.name}.`);
  }

  const fields = new Map((definition.configFields ?? []).map(field => [field.name, field]));
  const props: Record<string, string | number> = {};

  for (const [key, rawValue] of Object.entries(value)) {
    const field = fields.get(key);

    if (!field) {
      continue;
    }

    if (field.type === 'number') {
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
        throw new Error(`${definition.name} has an invalid ${field.label.toLowerCase()}.`);
      }
      props[key] = rawValue;
    } else {
      const stringValue = readShortString(rawValue, field.label, 2000, !!field.required);
      const options = field.optionsByEntityType?.website ?? field.options;

      if (
        field.type === 'select' &&
        options &&
        !options.some(option => option.value === stringValue)
      ) {
        throw new Error(`${definition.name} has an invalid ${field.label.toLowerCase()}.`);
      }

      if (
        field.type === 'report' &&
        stringValue &&
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          stringValue,
        )
      ) {
        throw new Error(`${definition.name} has an invalid saved report reference.`);
      }

      props[key] = stringValue;
    }
  }

  return Object.keys(props).length ? props : undefined;
}

function sanitizeColumn(value: unknown): BoardColumn {
  if (!isRecord(value)) {
    throw new Error('Every dashboard column must be an object.');
  }

  if (value.component == null) {
    return { id: uuid(), component: undefined };
  }

  if (!isRecord(value.component)) {
    throw new Error('Every dashboard component must be an object.');
  }

  const type = readShortString(value.component.type, 'Component type', 100, true);
  const definition = getComponentDefinition(type);

  if (!definition) {
    throw new Error(`Unsupported app dashboard component: ${type}.`);
  }

  const size =
    typeof value.size === 'number' && Number.isFinite(value.size)
      ? Math.min(100, Math.max(1, value.size))
      : undefined;

  return {
    id: uuid(),
    ...(size ? { size } : {}),
    component: {
      type,
      title: readShortString(value.component.title, 'Component title', 100) || undefined,
      description:
        readShortString(value.component.description, 'Component description', 500) || undefined,
      props: sanitizeProps(value.component.props, definition),
    },
  };
}

function sanitizeRow(value: unknown): BoardRow {
  if (!isRecord(value) || !Array.isArray(value.columns) || value.columns.length > 4) {
    throw new Error('Each dashboard row must contain between one and four columns.');
  }

  if (value.columns.length === 0) {
    throw new Error('Dashboard rows cannot be empty.');
  }

  const size =
    typeof value.size === 'number' && Number.isFinite(value.size)
      ? Math.min(1200, Math.max(80, value.size))
      : undefined;

  return {
    id: uuid(),
    ...(size ? { size } : {}),
    columns: value.columns.map(sanitizeColumn),
  };
}

export function parseMaapBoardImport(value: unknown): ImportedBoard {
  if (!isRecord(value) || value.format !== IMPORT_FORMAT || value.version !== IMPORT_VERSION) {
    throw new Error(
      'Choose a version 1 Maap Board JSON file. Other dashboard formats are not supported.',
    );
  }

  if (!Array.isArray(value.rows) || value.rows.length > 20) {
    throw new Error('A Maap Board import can contain at most 20 rows.');
  }

  return {
    name: readShortString(value.name, 'Dashboard name', 100, true),
    description: readShortString(value.description, 'Dashboard description', 500),
    parameters: {
      rows: value.rows.map(sanitizeRow),
    },
  };
}

function NewDashboardForm({
  isPending,
  error,
  onCancel,
  onSubmit,
}: {
  isPending: boolean;
  error?: string;
  onCancel: () => void;
  onSubmit: (data: { name: string }) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ defaultValues: { name: '' } });
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <Field label="Name" invalid={!!errors.name} error={errors.name?.message}>
        <Input
          autoFocus
          autoComplete="off"
          maxLength={100}
          {...register('name', {
            required: 'Required',
            validate: value => !!value.trim() || 'Enter a dashboard name.',
          })}
        />
      </Field>
      <div
        className={styles.formActions}
        style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}
      >
        <Button variant="secondary" fill="text" disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          Create
        </Button>
      </div>
    </form>
  );
}

function ImportDashboardForm({
  onImport,
  onClose,
}: {
  onImport: (board: ImportedBoard) => Promise<Board>;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const submit = async () => {
    if (!file || pending) return;
    setPending(true);
    setError('');
    try {
      if (file.size > IMPORT_FILE_LIMIT)
        throw new Error('Maap Board files must be 256 KB or smaller.');
      await onImport(parseMaapBoardImport(JSON.parse(await file.text())));
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? 'The file is not valid JSON.'
          : e instanceof Error
            ? e.message
            : 'Dashboard import failed.',
      );
      setPending(false);
      return;
    }
    onClose();
  };
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        void submit();
      }}
    >
      <Stack direction="column" gap={1.5}>
        <label className={styles.fileField}>
          Dashboard export file (.json)
          <input
            type="file"
            accept=".json,application/json"
            disabled={pending}
            onChange={event => {
              setFile(event.target.files?.[0] ?? null);
              setError('');
            }}
          />
        </label>
        <Text variant="bodySmall" color="secondary">
          Use a version 1 Maap Board JSON export. TelemetryDeck exports are not supported.
        </Text>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div
          className={styles.formActions}
          style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}
        >
          <Button variant="secondary" fill="text" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!file || pending}>
            Import
          </Button>
        </div>
      </Stack>
    </form>
  );
}

export default function DashboardsScreen({ websiteId }: { websiteId: string }) {
  const {
    data: website,
    isLoading: isWebsiteLoading,
    error: websiteError,
    refetch: refetchWebsite,
  } = useWebsiteQuery(websiteId);
  const { user } = useLoginQuery();
  const { get, post, useMutation, useQuery } = useApi();
  const { modified, touch } = useModified('boards');
  const { renderUrl, query, updateParams, router } = useNavigation();
  const selectedBoardId = query.dashboardId;
  const selectDashboard = (dashboardId: string) =>
    router.push(updateParams({ dashboardId }), { scroll: false });
  const { getErrorMessage } = useMessages();
  const teamId = website?.teamId ?? undefined;
  const { data: teamMembers } = useTeamMembersQuery(teamId ?? '');
  const canCreate =
    !!website &&
    !!user &&
    user.role !== ROLES.viewOnly &&
    (user.isAdmin ||
      !teamId ||
      teamMembers?.data.some(
        member => member.userId === user.id && member.role !== ROLES.teamViewOnly,
      ));

  const boardsQuery = useQuery<PageResult<Board[]>>({
    queryKey: ['app-dashboards', { websiteId, teamId, modified }],
    enabled: !!website && !websiteError,
    queryFn: async ({ signal }) => {
      const path = teamId ? `/teams/${teamId}/boards` : '/boards';
      const getPage = (page: number): Promise<PageResult<Board[]>> =>
        get(
          path,
          { page, pageSize: PAGE_SIZE, orderBy: 'createdAt', sortDescending: true },
          undefined,
          signal,
        );
      const first = await getPage(1);
      const pageCount = Math.ceil(first.count / PAGE_SIZE);
      const rest = await Promise.all(
        Array.from({ length: pageCount - 1 }, (_, index) => getPage(index + 2)),
      );
      const data = [first, ...rest]
        .flatMap(page => page.data)
        .filter(
          board => board.type === BOARD_TYPES.website && board.parameters?.websiteId === websiteId,
        );

      return { ...first, data, count: data.length, page: 1, pageSize: data.length || PAGE_SIZE };
    },
  });

  const boards = boardsQuery.data?.data ?? [];
  const selectedBoard = useMemo(
    () => boards.find(board => board.id === selectedBoardId),
    [boards, selectedBoardId],
  );
  const createMutation = useMutation({
    mutationFn: (board: ImportedBoard) =>
      post('/boards', {
        name: board.name,
        description: board.description,
        type: BOARD_TYPES.website,
        teamId,
        parameters: {
          ...board.parameters,
          websiteId,
        },
      }),
    onSuccess: (board: Board) => {
      touch('boards');
      selectDashboard(board.id);
    },
  });

  const loading = isWebsiteLoading || boardsQuery.isLoading;
  const error = websiteError || boardsQuery.error;

  return (
    <div className={styles.screen} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        className={styles.pageHeader}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div className={styles.titleBlock} style={{ display: 'grid', gap: 4 }}>
          <Text element="h2" variant="h4">
            Dashboards
          </Text>
          <Text color="secondary">Build app-scoped views from Maap Board components.</Text>
        </div>
        {canCreate && (
          <div
            className={styles.headerActions}
            style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}
          >
            <DialogButton
              icon={<Plus />}
              label="New Dashboard"
              variant="primary"
              width="520px"
              onPress={() => createMutation.reset()}
            >
              {({ close }) => (
                <NewDashboardForm
                  isPending={createMutation.isPending}
                  error={createMutation.error ? getErrorMessage(createMutation.error) : undefined}
                  onCancel={close}
                  onSubmit={({ name }) =>
                    createMutation.mutate(
                      {
                        name: name.trim(),
                        description: '',
                        parameters: {
                          rows: [{ id: uuid(), columns: [{ id: uuid(), component: null }] }],
                        },
                      },
                      { onSuccess: close },
                    )
                  }
                />
              )}
            </DialogButton>
            <DialogButton
              icon={<FileUp />}
              label="Import Dashboard"
              variant="outline"
              width="520px"
              onPress={() => createMutation.reset()}
            >
              {({ close }) => (
                <ImportDashboardForm
                  onClose={close}
                  onImport={board => createMutation.mutateAsync(board)}
                />
              )}
            </DialogButton>
          </div>
        )}
      </div>

      {boards.length > 0 && (
        <nav className={styles.boardBar} aria-label="Saved dashboards">
          {boards.map(board => (
            <button
              key={board.id}
              type="button"
              className={styles.boardItem}
              aria-current={selectedBoardId === board.id ? 'page' : undefined}
              onClick={() => selectDashboard(board.id)}
            >
              {board.name}
            </button>
          ))}
        </nav>
      )}

      <Panel className={styles.canvas} minHeight="440px">
        {loading ? (
          <Stack justifyContent="center" alignItems="center" minHeight="360px">
            <progress aria-label="Loading" />
          </Stack>
        ) : error ? (
          <EmptyPlaceholder
            title="Dashboards could not be loaded"
            description={getErrorMessage(error)}
            minHeight="360px"
          >
            <Button
              variant="secondary"
              fill="outline"
              disabled={boardsQuery.isFetching}
              onClick={() => {
                if (websiteError) {
                  void refetchWebsite();
                } else {
                  void boardsQuery.refetch();
                }
              }}
            >
              Retry
            </Button>
          </EmptyPlaceholder>
        ) : selectedBoard ? (
          <Stack direction="column" gap={2}>
            <div
              className={styles.boardHeader}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div className={styles.titleBlock} style={{ display: 'grid', gap: 4 }}>
                <Text element="h3" variant="h5">
                  {selectedBoard.name}
                </Text>
                {selectedBoard.description && (
                  <Text color="secondary">{selectedBoard.description}</Text>
                )}
              </div>
              {canCreate && (
                <LinkButton
                  className={styles.boardAction}
                  href={renderUrl(`/boards/${selectedBoard.id}/design`, false)}
                  variant="outline"
                >
                  Design dashboard
                </LinkButton>
              )}
            </div>
            <WebsiteControls websiteId={websiteId} allowDateFilter={false} />
            <BoardProvider key={selectedBoard.id} boardId={selectedBoard.id}>
              <BoardViewBody showEntityBadges={false} />
            </BoardProvider>
          </Stack>
        ) : (
          <EmptyPlaceholder
            icon={<Gauge />}
            title={boards.length ? 'Open a dashboard' : 'Create your first dashboard'}
            description={
              boards.length
                ? 'Choose a saved dashboard above.'
                : canCreate
                  ? 'Dashboards let you arrange supported Maap Board components for this app.'
                  : 'No dashboards are available for this app. Ask an editor to create one.'
            }
            minHeight="360px"
          />
        )}
      </Panel>
    </div>
  );
}
