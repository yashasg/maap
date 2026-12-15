'use client';

import { Button, Icon, ListItem, Select } from '@umami/react-zen';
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
import {
  Apple,
  ChevronDown,
  CircleAlert,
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
} from './useWorkspaceHome';
import { WebsiteAddButton } from './WebsiteAddButton';
import { detectPlatform, formatPlatformDomain } from './WebsiteAddForm';
import styles from './WorkspaceHome.module.css';

const timezones = ['UTC', ...Intl.supportedValuesOf('timeZone').filter(value => value !== 'UTC')];

type WebsiteListResponse = {
  data: Website[];
  count: number;
};

function getPlatform(website: Website) {
  const platform = website.domain ? detectPlatform(website.domain.toLowerCase()) : 'website';

  if (platform === 'ios' || platform === 'macos') {
    return { label: platform === 'ios' ? 'iOS' : 'macOS', icon: <Apple />, native: true };
  }

  if (platform === 'android') {
    return { label: 'Android', icon: <Smartphone />, native: true };
  }

  return {
    label: formatPlatformDomain(website.domain) || decodePunycodeDomain(website.domain),
    icon: <Globe />,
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
  const [timezoneSearch, setTimezoneSearch] = useState('');
  const [selected, setSelected] = useState<string[] | null>(null);
  const [destination, setDestination] = useState('choose');
  const [moving, setMoving] = useState<string[]>([]);
  const [failed, setFailed] = useState<Website[]>([]);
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
  const websitesQuery = useUserWebsitesQuery(
    { userId: user.id, teamId },
    { pageSize: 1000, orderBy: 'name', search: search || undefined, page: undefined },
  );
  const countQuery = useWorkspaceAppCount(user.id, teamId, !!search);
  const response = websitesQuery.data as WebsiteListResponse | undefined;
  const appsReady =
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
  const movingSelection = selected !== null && moving.length > 0;
  if (appsReady && selected && !movingSelection && selectedIds.length !== selected.length) {
    setSelected(selectedIds);
  }
  const moveIds = selectedIds?.filter(id => (assignments.get(id) ?? '') !== destination);
  const validDestination =
    !destination || foldersQuery.folders.some(folder => folder.id === destination);
  const workspaceName = teamId ? team?.name || t('workspace') : user.username;
  const filteredTimezones = timezoneSearch
    ? timezones.filter(item =>
        item.toLocaleLowerCase().includes(timezoneSearch.toLocaleLowerCase()),
      )
    : timezones;

  const handleTestMode = () => {
    router.push(
      updateParams({
        testMode: testMode ? undefined : 'true',
        tag: testTag ? undefined : query.tag,
        page: undefined,
      }),
    );
  };

  const handleMove = async (ids: string[], folderId: string) => {
    setMoving(current => [...current, ...ids]);
    setFailed(current => current.filter(app => !ids.includes(app.id)));
    const failures = await foldersQuery.moveWebsites(ids, folderId || null);
    setMoving(current => current.filter(id => !ids.includes(id)));
    if (failures.length) {
      setFailed(current => [...current, ...websites.filter(app => failures.includes(app.id))]);
    }
    if (selected) {
      setSelected(failures.length ? failures : null);
    }
  };

  const renderCard = (website: Website) => {
    const { id, name } = website;
    const pending = moving.includes(id);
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
            <label className={styles.selectApp}>
              <input
                type="checkbox"
                checked={selectedIds.includes(id)}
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
              {pending ? t('moving') : t('select')}
            </label>
          ) : (
            <FolderSelect
              folders={foldersQuery.folders}
              name={name}
              value={assignments.get(id) ?? ''}
              disabled={pending}
              onChange={folderId => void handleMove([id], folderId)}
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
                  <Icon size="sm">
                    <Globe />
                  </Icon>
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
          <Select
            className={styles.timezone}
            aria-label={t('timezone')}
            value={timezone}
            allowSearch
            maxHeight={360}
            onSearch={setTimezoneSearch}
            onOpenChange={open => open && setTimezoneSearch('')}
            onChange={(value: string | number) => saveTimezone(String(value))}
          >
            {filteredTimezones.map(item => (
              <ListItem key={item} id={item}>
                {item}
              </ListItem>
            ))}
          </Select>
          <button
            type="button"
            className={styles.testModeButton}
            aria-pressed={testMode}
            onClick={handleTestMode}
          >
            {testMode ? t('test-mode-on') : `+ ${t('test-mode')}`}
          </button>
          {canMove &&
            appsReady &&
            visibleWebsites.length > 1 &&
            foldersQuery.folders.length > 0 &&
            !selected && (
              <Button
                isDisabled={moving.length > 0}
                onPress={() => {
                  setDestination('choose');
                  setSelected([]);
                }}
              >
                {t('select-apps')}
              </Button>
            )}
        </div>
        {canMove && selected && (
          <div className={styles.bulkActions}>
            <span role="status">{t('selected', { count: selectedIds.length })}</span>
            <FolderSelect
              folders={foldersQuery.folders}
              value={destination}
              disabled={movingSelection}
              onChange={setDestination}
            />
            <Button
              variant="primary"
              isDisabled={!appsReady || !moveIds.length || !validDestination || movingSelection}
              onPress={() => void handleMove(moveIds, destination)}
            >
              {movingSelection ? t('moving') : t('move')}
            </Button>
            <Button isDisabled={movingSelection} onPress={() => setSelected(null)}>
              {t('cancel')}
            </Button>
          </div>
        )}
        {failed.map(app => (
          <div key={app.id} className={styles.errorNotice} role="alert">
            <CircleAlert size={16} aria-hidden />
            <span>{t('move-error', { name: app.name })}</span>
          </div>
        ))}
        {(foldersQuery.isError || metricsQuery.isError || countError) && (
          <div className={styles.errorNotice} role="alert">
            <CircleAlert size={16} aria-hidden />
            {foldersQuery.isError && <span>{t('folders-error')}</span>}
            {metricsQuery.isError && <span>{t('metrics-error')}</span>}
            {countError && <span>{t('count-error')}</span>}
            <button
              type="button"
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
            </button>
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
              <button type="button" onClick={() => void websitesQuery.refetch()}>
                {t('try-again')}
              </button>
            </div>
          ) : visibleWebsites.length === 0 ? (
            <div className={styles.empty}>
              {search ? (
                <>
                  <p>{t('no-search-results', { search: query.search })}</p>
                  <button
                    type="button"
                    onClick={() =>
                      router.replace(updateParams({ search: undefined, page: undefined }))
                    }
                  >
                    {t('clear-search')}
                  </button>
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
                    collapsible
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
  return (
    <label className={styles.moveControl}>
      <span aria-live="polite">{name && disabled ? t('moving') : t('folder')}</span>
      <select
        className={styles.nativeSelect}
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
      aria-label={t('app-card-label', { name: website.name })}
    >
      <div className={styles.cardHeader}>
        <div className={styles.appIdentity}>
          <Icon size="sm">{platform.icon}</Icon>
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
              <Icon size="sm">
                <Pencil />
              </Icon>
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
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();

    if (!trimmed) {
      return;
    }

    try {
      await onCreate(trimmed);
      setName('');
      setIsOpen(false);
    } catch {
      // The mutation error is rendered in the dialog.
    }
  };

  return (
    <>
      <Button onPress={() => setIsOpen(true)}>
        <Icon size="sm">
          <FolderPlus />
        </Icon>
        {t('new-folder')}
      </Button>
      <DialogButton title={t('new-folder')} width="400px" isOpen={isOpen} onOpenChange={setIsOpen}>
        {({ close }) => (
          <form className={styles.folderForm} onSubmit={handleSubmit}>
            <label>
              {t('folder-name')}
              <input
                className={styles.folderInput}
                value={name}
                maxLength={100}
                autoFocus
                autoComplete="off"
                onChange={event => setName(event.target.value)}
              />
            </label>
            {error && (
              <p className={styles.formError} role="alert">
                {t('folder-error')}
              </p>
            )}
            <div className={styles.formActions}>
              <Button onPress={close} isDisabled={isPending}>
                {t('cancel')}
              </Button>
              <Button variant="primary" type="submit" isDisabled={isPending || !name.trim()}>
                {isPending ? t('creating') : t('create-folder')}
              </Button>
            </div>
          </form>
        )}
      </DialogButton>
    </>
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
