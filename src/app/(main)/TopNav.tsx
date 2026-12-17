'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import Link from '@/components/common/Link';
import { useNavigation } from '@/components/hooks';
import { Minus, Search } from '@/components/icons';
import { BoardSelect } from '@/components/input/BoardSelect';
import { LinkSelect } from '@/components/input/LinkSelect';
import { PixelSelect } from '@/components/input/PixelSelect';
import { TeamsButton } from '@/components/input/TeamsButton';
import { UserButton } from '@/components/input/UserButton';
import { WebsiteSelect } from '@/components/input/WebsiteSelect';
import { Logo } from '@/components/svg';
import workspaceStyles from './TopNav.module.css';
import styles from './websites/[websiteId]/app-metrics/AppReports.module.css';

export function TopNav({
  propertyReports = false,
  workspaceHome = false,
}: {
  propertyReports?: boolean;
  workspaceHome?: boolean;
}) {
  const { websiteId, linkId, pixelId, boardId, teamId, query, router, updateParams, renderUrl } =
    useNavigation();
  const t = useTranslations('workspaceHome');
  const searchRef = useRef<HTMLInputElement>(null);
  const pendingSearchRef = useRef<string | null>(null);
  const urlSearch = String(query.search || '');
  const [searchValue, setSearchValue] = useState(urlSearch);
  const [shortcutModifier, setShortcutModifier] = useState('⌘/Ctrl');
  const standalone = propertyReports || workspaceHome;

  const navigateToEntity = (basePath: string, value: string | number | null) => {
    if (value === null || value === undefined || value === '') {
      return;
    }

    router.push(
      renderUrl(
        `${basePath}/${value}`,
        workspaceHome ? { search: undefined, page: undefined } : false,
      ),
    );
  };

  const handleWebsiteChange = (value: string | number | null) => {
    navigateToEntity('/websites', value);
  };

  const handleLinkChange = (value: string | number | null) => {
    navigateToEntity('/links', value);
  };

  const handlePixelChange = (value: string | number | null) => {
    navigateToEntity('/pixels', value);
  };

  const handleBoardChange = (value: string | number | null) => {
    navigateToEntity('/boards', value);
  };

  useEffect(() => {
    if (!workspaceHome) {
      return;
    }

    setShortcutModifier(
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl',
    );

    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    const handleHistoryNavigation = () => {
      pendingSearchRef.current = null;
      setSearchValue(new URLSearchParams(window.location.search).get('search') || '');
    };

    window.addEventListener('keydown', handleShortcut);
    window.addEventListener('popstate', handleHistoryNavigation);
    return () => {
      window.removeEventListener('keydown', handleShortcut);
      window.removeEventListener('popstate', handleHistoryNavigation);
    };
  }, [workspaceHome]);

  useEffect(() => {
    if (!workspaceHome) {
      return;
    }

    if (pendingSearchRef.current !== null) {
      if (urlSearch !== pendingSearchRef.current) {
        return;
      }

      pendingSearchRef.current = null;
    }

    setSearchValue(urlSearch);
  }, [urlSearch, workspaceHome]);

  const handleSearchChange = (value: string) => {
    pendingSearchRef.current = value;
    setSearchValue(value);
    router.replace(
      updateParams({
        search: value || undefined,
        page: undefined,
      }),
    );
  };

  return (
    <header
      className={`${workspaceStyles.bar} ${propertyReports ? styles.topBar : workspaceHome ? workspaceStyles.workspaceTopBar : ''}`}
    >
      {standalone && (
        <Link
          href={renderUrl('/websites', false)}
          className={propertyReports ? styles.brand : workspaceStyles.brand}
          aria-label="Maap"
        >
          <Logo aria-hidden />
        </Link>
      )}
      <div
        className={`${workspaceStyles.selectors} ${propertyReports ? styles.pickers : workspaceHome ? workspaceStyles.pickers : ''}`}
      >
        <div className={workspaceHome ? workspaceStyles.teamPicker : workspaceStyles.team}>
          <TeamsButton compact={standalone} collapseOnPhone={propertyReports} />
        </div>
        {(workspaceHome || websiteId || linkId || pixelId || boardId) && (
          <>
            <Minus
              size={16}
              className={workspaceStyles.pickerDivider}
              style={{ margin: '0 4px', transform: 'rotate(90deg)', flexShrink: 0 }}
              aria-hidden="true"
            />
            {(workspaceHome || websiteId) && (
              <WebsiteSelect
                className={workspaceStyles.entityPicker}
                websiteId={websiteId}
                teamId={teamId}
                includeTeams={!teamId}
                onChange={handleWebsiteChange}
                placeholder={workspaceHome ? t('choose-app') : undefined}
              />
            )}
            {linkId && (
              <LinkSelect
                linkId={linkId}
                teamId={teamId}
                onChange={handleLinkChange}
                className={workspaceStyles.entityPicker}
              />
            )}
            {pixelId && (
              <PixelSelect
                pixelId={pixelId}
                teamId={teamId}
                onChange={handlePixelChange}
                className={workspaceStyles.entityPicker}
              />
            )}
            {boardId && (
              <BoardSelect
                boardId={boardId}
                teamId={teamId}
                onChange={handleBoardChange}
                className={workspaceStyles.entityPicker}
              />
            )}
          </>
        )}
      </div>
      {workspaceHome && (
        <>
          <span className={workspaceStyles.divider} aria-hidden />
          <label className={workspaceStyles.search}>
            <Search size={15} aria-hidden />
            <input
              ref={searchRef}
              type="search"
              aria-label={t('search-apps')}
              placeholder={t('search-apps')}
              value={searchValue}
              onChange={event => handleSearchChange(event.target.value)}
            />
            <kbd className={workspaceStyles.shortcut}>{shortcutModifier} K</kbd>
          </label>
        </>
      )}
      {standalone && (
        <div className={propertyReports ? styles.account : workspaceStyles.account}>
          <UserButton showText={false} />
        </div>
      )}
    </header>
  );
}
