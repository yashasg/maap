'use client';
import { Icon, Row } from '@umami/react-zen';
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
    <Row
      position="sticky"
      top="0"
      alignItems="center"
      justifyContent="flex-start"
      paddingY="2"
      paddingX="3"
      paddingRight="5"
      width="100%"
      zIndex={100}
      backgroundColor="surface-raised"
      className={
        propertyReports
          ? styles.topBar
          : workspaceHome
            ? workspaceStyles.workspaceTopBar
            : undefined
      }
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
      <Row
        alignItems="center"
        className={
          propertyReports ? styles.pickers : workspaceHome ? workspaceStyles.pickers : undefined
        }
      >
        <div className={workspaceHome ? workspaceStyles.teamPicker : undefined}>
          <TeamsButton compact={standalone} />
        </div>
        {(workspaceHome || websiteId || linkId || pixelId || boardId) && (
          <>
            <Icon
              size="sm"
              color="muted"
              rotate={90}
              className={workspaceHome ? workspaceStyles.pickerDivider : undefined}
              style={{ opacity: 0.7, margin: '0 6px' }}
              aria-hidden="true"
            >
              <Minus />
            </Icon>
            {(workspaceHome || websiteId) && (
              <div
                className={workspaceHome ? workspaceStyles.workspaceAppPicker : undefined}
                style={{ minWidth: 0 }}
              >
                <WebsiteSelect
                  websiteId={websiteId}
                  teamId={teamId}
                  includeTeams={!teamId}
                  onChange={handleWebsiteChange}
                  placeholder={workspaceHome ? 'Select an app' : undefined}
                  buttonProps={{
                    style: standalone
                      ? {
                          minWidth: 0,
                          width: '100%',
                          maxWidth: workspaceHome
                            ? 'var(--app-picker-max-width, min(28vw, 200px))'
                            : 'min(28vw, 200px)',
                        }
                      : { minWidth: 200, maxWidth: 200 },
                  }}
                />
              </div>
            )}
            {linkId && (
              <LinkSelect
                linkId={linkId}
                teamId={teamId}
                onChange={handleLinkChange}
                buttonProps={{
                  className:
                    'border-transparent bg-transparent shadow-none hover:border-transparent hover:bg-interactive active:bg-interactive-hover',
                  style: { minHeight: 40, minWidth: 200, maxWidth: 200 },
                }}
              />
            )}
            {pixelId && (
              <PixelSelect
                pixelId={pixelId}
                teamId={teamId}
                onChange={handlePixelChange}
                buttonProps={{
                  className:
                    'border-transparent bg-transparent shadow-none hover:border-transparent hover:bg-interactive active:bg-interactive-hover',
                  style: { minHeight: 40, minWidth: 200, maxWidth: 200 },
                }}
              />
            )}
            {boardId && (
              <BoardSelect
                boardId={boardId}
                teamId={teamId}
                onChange={handleBoardChange}
                buttonProps={{
                  className:
                    'border-transparent bg-transparent shadow-none hover:border-transparent hover:bg-interactive active:bg-interactive-hover',
                  style: { minHeight: 40, minWidth: 200, maxWidth: 200 },
                }}
              />
            )}
          </>
        )}
      </Row>
      {workspaceHome && (
        <>
          <span className={workspaceStyles.divider} aria-hidden />
          <label className={workspaceStyles.search}>
            <Search size={15} aria-hidden />
            <input
              ref={searchRef}
              type="search"
              aria-label="Search apps"
              placeholder="Search apps"
              value={searchValue}
              onChange={event => handleSearchChange(event.target.value)}
            />
            <kbd className={workspaceStyles.shortcut}>{shortcutModifier} K</kbd>
          </label>
        </>
      )}
      {standalone ? (
        <div className={propertyReports ? styles.account : workspaceStyles.account}>
          <UserButton showText={false} />
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            bottom: -16,
            left: 0,
            right: 0,
            height: 16,
            background: 'linear-gradient(to bottom, var(--zen-surface-raised), transparent)',
            pointerEvents: 'none',
          }}
        />
      )}
    </Row>
  );
}
