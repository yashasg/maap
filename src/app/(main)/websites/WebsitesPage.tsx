'use client';
import { Button, Checkbox, Combobox, Field, getInputStyles, Input, useTheme2 } from '@grafana/ui';
import { useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useMemo, useState } from 'react';
import Link from '@/components/common/Link';
import { LinkButton } from '@/components/common/LinkButton';
import {
  useDateParameters,
  useLoginQuery,
  useNavigation,
  useTeamQuery,
  useTimezone,
  useUserWebsitesQuery,
} from '@/components/hooks';
import { useDebounce } from '@/components/hooks/useDebounce';
import {
  Apple,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  FolderPlus,
  Globe,
  Pencil,
  Smartphone,
  Users,
} from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import type { Website } from '@/generated/prisma/client';
import { ROLES, TEAM_ROLE_RANK } from '@/lib/constants';
import { decodePunycodeDomain } from '@/lib/format';
import {
  useWorkspaceAppCount,
  useWorkspaceCardMetrics,
  useWorkspaceFolders,
  useWorkspaceHeartbeat,
  type WorkspaceCardMetric,
  type WorkspaceFolder,
  type WorkspaceMove,
} from './useWorkspaceHome';
import { WebsiteAddButton } from './WebsiteAddButton';
import { detectPlatform, formatPlatformDomain } from './WebsiteAddForm';
import styles from './WorkspaceHome.module.css';

const timezones = [
  'UTC',
  ...Intl.supportedValuesOf('timeZone').filter(value => value !== 'UTC'),
].map(value => ({ value, label: value }));

type WebsiteListResponse = {
  data: Website[];
  count: number;
};

type MoveIntent = WorkspaceMove & {
  name: string;
  fromFolderId: string | null;
  action: 'move' | 'undo';
};

function getPlatform(website: Website) {
  const platform = website.domain ? detectPlatform(website.domain.toLowerCase()) : 'website';

  if (platform === 'ios' || platform === 'macos') {
    return {
      label: platform === 'ios' ? 'iOS' : 'macOS',
      icon: <Apple size={16} aria-hidden />,
      native: true,
    };
  }

  if (platform === 'android') {
    return { label: 'Android', icon: <Smartphone size={16} aria-hidden />, native: true };
  }

  return {
    label: formatPlatformDomain(website.domain) || decodePunycodeDomain(website.domain),
    icon: <Globe size={16} aria-hidden />,
    native: false,
  };
}

export function WebsitesPage() {
  const navigation = useNavigation();
  return <WorkspaceHome key={navigation.teamId} navigation={navigation} />;
}

function WorkspaceHome({ navigation }: { navigation: ReturnType<typeof useNavigation> }) {
  const t = useTranslations('workspaceHome');
  const { user } = useLoginQuery();
  const { teamId, query, router, updateParams, renderUrl } = navigation;
  const { data: team, isError: teamError } = useTeamQuery(teamId, { placeholderData: undefined });
  const { startAt, endAt } = useDateParameters();
  const { timezone, saveTimezone } = useTimezone();
  const [selected, setSelected] = useState<string[] | null>(null);
  const [destination, setDestination] = useState('choose');
  const [moving, setMoving] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState<MoveIntent[]>([]);
  const [completed, setCompleted] = useState<MoveIntent[]>([]);
  const testTag = query.tag === 'test' || query.tag === 'eq.test';
  const testMode = query.testMode === 'true' || testTag;
  const search = String(query.search || '')
    .trim()
    .toLocaleLowerCase();
  const canManage =
    (user.role === ROLES.admin || user.role === ROLES.user) &&
    (!teamId ||
      (!teamError &&
        team?.members?.some(
          member =>
            member.userId === user.id &&
            TEAM_ROLE_RANK[member.role] >= TEAM_ROLE_RANK[ROLES.teamMember],
        )));
  const debouncedSearch = useDebounce(search, 300);
  const searchReady = !search || search === debouncedSearch;
  const websitesQuery = useUserWebsitesQuery(
    { userId: user.id, teamId },
    { pageSize: 1000, orderBy: 'name', search: search || undefined, page: undefined },
    { enabled: searchReady },
  );
  const countQuery = useWorkspaceAppCount(user.id, teamId, !!search);
  const response = websitesQuery.data as WebsiteListResponse | undefined;
  const appsReady =
    searchReady &&
    !!response &&
    !websitesQuery.isLoading &&
    !websitesQuery.isError &&
    !websitesQuery.isPlaceholderData;
  const websites = response?.data ?? [];
  const visibleWebsites = useMemo(
    () =>
      search
        ? websites.filter(website =>
            `${website.name} ${website.domain}`.toLocaleLowerCase().includes(search),
          )
        : websites,
    [search, websites],
  );
  const websiteIds = useMemo(() => websites.map(website => website.id), [websites]);
  const metricsQuery = useWorkspaceCardMetrics({
    websiteIds,
    startAt,
    endAt,
    testMode,
    teamId,
  });
  const foldersQuery = useWorkspaceFolders(teamId);
  const canMove = canManage && !foldersQuery.isPending && !foldersQuery.isError;
  const countError = !!search && countQuery.isError;
  const hasDataError =
    websitesQuery.isError ||
    foldersQuery.isError ||
    metricsQuery.isError ||
    countError ||
    teamError;
  const metrics = useMemo(
    () => new Map(metricsQuery.data?.data.map(metric => [metric.websiteId, metric])),
    [metricsQuery.data],
  );
  const assignments = useMemo(
    () => new Map(foldersQuery.assignments.map(item => [item.websiteId, item.folderId])),
    [foldersQuery.assignments],
  );
  const visibleIds = useMemo(
    () => new Set(visibleWebsites.map(website => website.id)),
    [visibleWebsites],
  );
  const unfiled = visibleWebsites.filter(website => !assignments.has(website.id));
  const selectedIds = selected?.filter(id => visibleIds.has(id));
  if (appsReady && selected && selectedIds.length !== selected.length) {
    setSelected(selectedIds);
  }
  if (!canMove && selected !== null) {
    setSelected(null);
  }
  const movingSelection = selected !== null && moving.size > 0;
  const moveIds = selectedIds?.filter(id => (assignments.get(id) ?? '') !== destination);
  const allVisibleSelected =
    visibleWebsites.length > 0 && selectedIds?.length === visibleWebsites.length;
  const validDestination =
    !destination || foldersQuery.folders.some(folder => folder.id === destination);
  const workspaceName = teamId ? team?.name || t('workspace') : user.username;

  const handleTestMode = () => {
    router.push(
      updateParams({
        testMode: testMode ? undefined : 'true',
        tag: testTag ? undefined : query.tag,
        page: undefined,
      }),
    );
  };

  const folderName = (folderId: string | null) =>
    folderId
      ? foldersQuery.folders.find(folder => folder.id === folderId)?.name || t('folder')
      : t('unfiled');

  const createMove = ({ id, name }: Website, folderId: string): MoveIntent => ({
    websiteId: id,
    name,
    fromFolderId: assignments.get(id) ?? null,
    folderId: folderId || null,
    action: 'move',
  });

  const handleMove = async (intents: MoveIntent[], updateSelection = false) => {
    if (!canMove || !intents.length || intents.some(item => moving.has(item.websiteId))) return;
    const ids = new Set(intents.map(item => item.websiteId));
    setMoving(current => new Set([...current, ...ids]));
    setFailed(current => current.filter(item => !ids.has(item.websiteId)));
    setCompleted(current => current.filter(item => !ids.has(item.websiteId)));
    const failures = await foldersQuery.moveWebsites(
      intents.map(({ websiteId, folderId }) => ({ websiteId, folderId })),
    );
    const failureIds = new Set(failures.map(failure => failure.websiteId));
    const successes = intents.filter(item => !failureIds.has(item.websiteId));
    setMoving(current => new Set([...current].filter(id => !ids.has(id))));
    if (failureIds.size) {
      setFailed(current => [...current, ...intents.filter(item => failureIds.has(item.websiteId))]);
    }
    if (successes.length) setCompleted(successes);
    if (updateSelection) setSelected(failureIds.size ? [...failureIds] : null);
  };

  const undoable = completed.filter(item => item.action === 'move');
  const handleUndo = () =>
    handleMove(
      undoable.map(item => ({
        ...item,
        fromFolderId: item.folderId,
        folderId: item.fromFolderId,
        action: 'undo',
      })),
    );
  const retryable = failed.filter(item => visibleIds.has(item.websiteId));
  const moveNoticeText = !completed.length
    ? ''
    : !undoable.length
      ? t('restore-success', { count: completed.length })
      : completed.every(item => item.folderId === completed[0].folderId)
        ? t('move-success', {
            count: completed.length,
            destination: folderName(completed[0].folderId),
          })
        : t('move-success-mixed', { count: completed.length });

  const renderCard = (website: Website) => {
    const { id, name } = website;
    const pending = moving.has(id);
    return (
      <WebsiteCard
        key={id}
        website={website}
        metric={metrics.get(id)}
        canManage={canManage}
        renderUrl={renderUrl}
      >
        {canMove &&
          (selected ? (
            <Checkbox
              className={styles.selectApp}
              label={pending ? t('moving') : t('select')}
              value={selectedIds.includes(id)}
              aria-label={t('select-app', { name })}
              disabled={movingSelection}
              onChange={event =>
                setSelected(
                  event.target.checked
                    ? [...selectedIds, id]
                    : selectedIds.filter(item => item !== id),
                )
              }
            />
          ) : (
            <FolderSelect
              folders={foldersQuery.folders}
              name={name}
              value={assignments.get(id) ?? ''}
              disabled={pending}
              onChange={folderId => void handleMove([createMove(website, folderId)])}
            />
          ))}
      </WebsiteCard>
    );
  };

  return (
    <main className={styles.page}>
      {testMode && (
        <div className={styles.testBanner} role="status">
          {t('test-data')}
          <span>{t('test-banner')}</span>
        </div>
      )}
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title} dir="auto">
              {workspaceName}
            </h1>
            <div className={styles.meta}>
              {appsReady && (!search || (!countError && countQuery.data != null)) && (
                <span className={styles.metaItem} role="status">
                  <Globe size={16} aria-hidden />
                  {search
                    ? t('matching-count', {
                        matches:
                          response.count > websites.length
                            ? response.count
                            : visibleWebsites.length,
                        count: countQuery.data,
                      })
                    : t('app-count', { count: response.count })}
                </span>
              )}
              {appsReady && visibleWebsites.length > 0 && (
                <details>
                  <summary>{t('count-help')}</summary>
                  {t('count-details')}
                </details>
              )}
              {metricsQuery.isFetching && <span>{t('updating-metrics')}</span>}
            </div>
          </div>
          {canManage && (
            <div className={styles.actions}>
              <WebsiteAddButton teamId={teamId} label={t('create-app')} />
              <FolderCreateButton
                onCreate={name => foldersQuery.createFolder.mutateAsync(name)}
                isPending={foldersQuery.createFolder.isPending}
                error={foldersQuery.createFolder.error}
              />
            </div>
          )}
        </header>

        <div className={styles.controls} aria-label={t('report-controls')}>
          <WebsiteDateFilter showButtons={false} showAllTime={false} />
          <div className={styles.timezone}>
            <Combobox
              aria-label={t('timezone')}
              value={timezone}
              options={timezones}
              onChange={({ value }) => saveTimezone(value)}
            />
          </div>
          <Button
            variant={testMode ? 'primary' : 'secondary'}
            aria-pressed={testMode}
            onClick={handleTestMode}
          >
            {testMode ? t('test-mode-on') : `+ ${t('test-mode')}`}
          </Button>
          {canMove &&
            appsReady &&
            visibleWebsites.length > 1 &&
            foldersQuery.folders.length > 0 &&
            !selected && (
              <Button
                variant="secondary"
                disabled={moving.size > 0}
                onClick={() => {
                  setDestination('choose');
                  setSelected([]);
                }}
              >
                {t('select-apps')}
              </Button>
            )}
        </div>
        <div className={styles.movePanel}>
          {canMove && selected && (
            <div className={styles.bulkActions} role="group" aria-label={t('move-selected-apps')}>
              <div className={styles.selectionInfo}>
                <span role="status">{t('selected', { count: selectedIds.length })}</span>
                <Button
                  variant="secondary"
                  fill="text"
                  disabled={!appsReady || !visibleWebsites.length || movingSelection}
                  onClick={() =>
                    setSelected(allVisibleSelected ? [] : visibleWebsites.map(({ id }) => id))
                  }
                >
                  {allVisibleSelected ? t('deselect-all') : t('select-all-visible')}
                </Button>
                <small>{t('selection-hint')}</small>
              </div>
              <FolderSelect
                folders={foldersQuery.folders}
                value={destination}
                disabled={movingSelection}
                onChange={setDestination}
              />
              <Button
                variant="primary"
                disabled={!appsReady || !moveIds.length || !validDestination || movingSelection}
                onClick={() => {
                  const ids = new Set(moveIds);
                  void handleMove(
                    visibleWebsites
                      .filter(app => ids.has(app.id))
                      .map(app => createMove(app, destination)),
                    true,
                  );
                }}
              >
                {movingSelection ? t('moving') : t('move')}
              </Button>
              <Button
                variant="secondary"
                disabled={movingSelection}
                onClick={() => setSelected(null)}
              >
                {t('cancel')}
              </Button>
            </div>
          )}
          {completed.length > 0 && (
            <div className={styles.moveNotice} role="status" aria-live="polite">
              <CircleCheck size={16} aria-hidden />
              <span>{moveNoticeText}</span>
              {undoable.length > 0 && (
                <Button
                  variant="secondary"
                  fill="text"
                  disabled={!canMove || movingSelection}
                  onClick={handleUndo}
                >
                  {t('undo')}
                </Button>
              )}
              <Button variant="secondary" fill="text" onClick={() => setCompleted([])}>
                {t('dismiss')}
              </Button>
            </div>
          )}
          {retryable.length > 0 && (
            <div className={styles.errorNotice} role="alert">
              <CircleAlert size={16} aria-hidden />
              <span>
                {t('move-failure', {
                  count: retryable.length,
                  names:
                    retryable
                      .slice(0, 3)
                      .map(item => item.name)
                      .join(', ') + (retryable.length > 3 ? '…' : ''),
                })}
              </span>
              <Button
                variant="secondary"
                fill="text"
                disabled={!appsReady || !canMove || movingSelection}
                onClick={() => void handleMove(retryable, selected !== null)}
              >
                {t('retry-failed')}
              </Button>
              <Button
                variant="secondary"
                fill="text"
                onClick={() =>
                  setFailed(current => current.filter(item => !visibleIds.has(item.websiteId)))
                }
              >
                {t('dismiss')}
              </Button>
            </div>
          )}
        </div>
        {(foldersQuery.isError || metricsQuery.isError || countError) && (
          <div className={styles.errorNotice} role="alert">
            <CircleAlert size={16} aria-hidden />
            {foldersQuery.isError && <span>{t('folders-error')}</span>}
            {metricsQuery.isError && <span>{t('metrics-error')}</span>}
            {countError && <span>{t('count-error')}</span>}
            <Button
              variant="secondary"
              fill="text"
              onClick={() => {
                if (foldersQuery.isError) {
                  void foldersQuery.refetch();
                }
                if (metricsQuery.isError) {
                  void metricsQuery.refetch();
                }
                if (countError) {
                  void countQuery.refetch();
                }
              }}
            >
              {t('try-again')}
            </Button>
          </div>
        )}

        <section className={styles.apps} aria-label={t('apps')}>
          {!appsReady && !websitesQuery.isError ? (
            <div className={styles.empty} role="status">
              {t('loading-apps')}
            </div>
          ) : websitesQuery.isError ? (
            <div className={styles.empty} role="alert">
              <p>{t('apps-error')}</p>
              <Button variant="secondary" onClick={() => void websitesQuery.refetch()}>
                {t('try-again')}
              </Button>
            </div>
          ) : visibleWebsites.length === 0 ? (
            <div className={styles.empty}>
              {search ? (
                <>
                  <p>{t('no-search-results', { search: query.search })}</p>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      router.replace(updateParams({ search: undefined, page: undefined }))
                    }
                  >
                    {t('clear-search')}
                  </Button>
                </>
              ) : (
                t('no-apps')
              )}
            </div>
          ) : (
            <>
              {unfiled.length > 0 && (
                <FolderSection
                  label={foldersQuery.folders.length > 0 ? t('unfiled') : t('apps')}
                  websites={unfiled}
                  renderCard={renderCard}
                />
              )}
              {foldersQuery.folders.map(folder => {
                const folderWebsites = visibleWebsites.filter(
                  website => assignments.get(website.id) === folder.id,
                );

                if (search && folderWebsites.length === 0) {
                  return null;
                }

                return (
                  <FolderSection
                    key={folder.id}
                    label={folder.name}
                    websites={folderWebsites}
                    renderCard={renderCard}
                    collapsible={!selected}
                  />
                );
              })}
            </>
          )}
        </section>

        <WorkspaceFooter hasDataError={hasDataError || failed.length > 0} />
      </div>
    </main>
  );
}

function FolderSection({
  label,
  websites,
  renderCard,
  collapsible = false,
}: {
  label: string;
  websites: Website[];
  renderCard: (website: Website) => ReactNode;
  collapsible?: boolean;
}) {
  const content =
    websites.length > 0 ? (
      <div className={styles.cardGrid}>{websites.map(renderCard)}</div>
    ) : (
      <FolderEmptyState />
    );

  if (!collapsible) {
    return (
      <section className={styles.folder}>
        <FolderHeading label={label} count={websites.length} />
        {content}
      </section>
    );
  }

  return (
    <details className={styles.folder} open>
      <summary>
        <ChevronDown size={16} aria-hidden />
        {label}
        <span className={styles.folderCount}>{websites.length}</span>
      </summary>
      {content}
    </details>
  );
}

function FolderHeading({ label, count }: { label: string; count: number }) {
  return (
    <div className={styles.folderHeading}>
      <h2>{label}</h2>
      <span className={styles.folderCount}>{count}</span>
    </div>
  );
}

function FolderEmptyState() {
  const t = useTranslations('workspaceHome');
  return <div className={styles.empty}>{t('empty-folder')}</div>;
}

function FolderSelect({
  folders,
  name,
  value,
  disabled,
  onChange,
}: {
  folders: WorkspaceFolder[];
  name?: string;
  value: string;
  disabled: boolean;
  onChange: (folderId: string) => void;
}) {
  const t = useTranslations('workspaceHome');
  const input = getInputStyles({ theme: useTheme2() }).input;
  return (
    <label className={styles.moveControl}>
      <span aria-live="polite">{name && disabled ? t('moving') : t('folder')}</span>
      <select
        className={`${input} ${styles.nativeSelect}`}
        aria-label={name ? t('move-app', { name }) : t('folder')}
        value={value}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
      >
        {!name && (
          <option value="choose" disabled>
            {t('choose-folder')}
          </option>
        )}
        <option value="">{t('unfiled')}</option>
        {folders.map(folder => (
          <option key={folder.id} value={folder.id} dir="auto">
            {folder.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function WebsiteCard({
  website,
  metric,
  canManage,
  children,
  renderUrl,
}: {
  website: Website;
  metric?: WorkspaceCardMetric;
  canManage: boolean;
  children: ReactNode;
  renderUrl: ReturnType<typeof useNavigation>['renderUrl'];
}) {
  const t = useTranslations('workspaceHome');
  const platform = getPlatform(website);
  const formatNumber = (value: number | null | undefined) =>
    value == null ? '—' : new Intl.NumberFormat().format(value);
  const appUrl = renderUrl(`/websites/${website.id}`, {
    search: undefined,
    page: undefined,
  });

  return (
    <article
      className={styles.card}
      data-test="website-card"
      aria-label={t(platform.native ? 'app-card-label' : 'website-card-label', {
        name: website.name,
      })}
    >
      <div className={styles.cardHeader}>
        <div className={styles.appIdentity}>
          {platform.icon}
          <Link href={appUrl} title={website.name} dir="auto">
            {website.name}
          </Link>
        </div>
        <span className={styles.platform} title={website.domain} dir="auto">
          {platform.label}
        </span>
      </div>
      <div className={styles.metricRow}>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            {platform.native ? <Users size={13} aria-hidden /> : <Globe size={13} aria-hidden />}
            {platform.native ? t('users') : t('sessions')}
          </span>
          <span className={styles.metricValue}>{formatNumber(metric?.users)}</span>
        </div>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            <CircleAlert size={13} aria-hidden />
            {platform.native ? t('errors') : t('website-errors')}
          </span>
          <span className={styles.metricValue}>{formatNumber(metric?.errors)}</span>
        </div>
      </div>
      {canManage && (
        <div className={styles.cardActions}>
          {children}
          <div className={styles.cardLinks}>
            <LinkButton
              href={renderUrl(`/websites/${website.id}/settings`)}
              variant="quiet"
              aria-label={t('edit-app', { name: website.name })}
              data-test="link-button-edit"
            >
              <Pencil size={16} aria-hidden />
              {t('edit')}
            </LinkButton>
          </div>
        </div>
      )}
    </article>
  );
}

function FolderCreateButton({
  onCreate,
  isPending,
  error,
}: {
  onCreate: (name: string) => Promise<unknown>;
  isPending: boolean;
  error: Error | null;
}) {
  const t = useTranslations('workspaceHome');
  const [name, setName] = useState('');
  const handleSubmit = async (event: FormEvent, close: () => void) => {
    event.preventDefault();
    const trimmed = name.trim();

    if (!trimmed) {
      return;
    }

    try {
      await onCreate(trimmed);
      setName('');
      close();
    } catch {
      // The mutation error is rendered in the dialog.
    }
  };

  return (
    <DialogButton label={t('new-folder')} icon={<FolderPlus />} width="400px">
      {({ close }) => (
        <form className={styles.folderForm} onSubmit={event => handleSubmit(event, close)}>
          <Field
            label={t('folder-name')}
            noMargin
            invalid={!!error}
            error={error ? t('folder-error') : undefined}
          >
            <Input
              value={name}
              maxLength={100}
              autoFocus
              autoComplete="off"
              onChange={event => setName(event.target.value)}
            />
          </Field>
          <div className={styles.formActions}>
            <Button variant="secondary" onClick={close} disabled={isPending}>
              {t('cancel')}
            </Button>
            <Button variant="primary" type="submit" disabled={isPending || !name.trim()}>
              {isPending ? t('creating') : t('create-folder')}
            </Button>
          </div>
        </form>
      )}
    </DialogButton>
  );
}

function WorkspaceFooter({ hasDataError }: { hasDataError: boolean }) {
  const t = useTranslations('workspaceHome');
  const heartbeat = useWorkspaceHeartbeat();
  const status = heartbeat.isError ? 'offline' : heartbeat.data?.ok ? 'online' : 'checking';

  return (
    <footer className={styles.footer}>
      <span>© {new Date().getFullYear()} Maap</span>
      <a href="https://github.com/yashasg/maap" target="_blank" rel="noreferrer">
        {t('source')}
      </a>
      <a href="https://github.com/yashasg/maap/issues" target="_blank" rel="noreferrer">
        {t('issues')}
      </a>
      {(!hasDataError || status === 'offline') && (
        <span className={styles.status}>
          <span className={styles.statusDot} data-state={status} aria-hidden />
          {t(`service-${status}`)}
        </span>
      )}
    </footer>
  );
}
