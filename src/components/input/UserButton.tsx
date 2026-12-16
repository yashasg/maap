import { Button, Dropdown, Menu } from '@grafana/ui';
import { useRouter } from 'next/navigation';
import { type MouseEvent, useState } from 'react';
import { useConfig, useLocale, useLoginQuery, useMessages, useMobile } from '@/components/hooks';
import { useTheme } from '@/components/hooks/useTheme';
import { UserCircle } from '@/components/icons';
import { DOCS_URL } from '@/lib/constants';
import { languages } from '@/lib/lang';

export interface UserButtonProps {
  showText?: boolean;
  onClose?: () => void;
}

export function UserButton({ showText = true, onClose }: UserButtonProps) {
  const { user } = useLoginQuery();
  const { cloudMode } = useConfig();
  const { t, labels } = useMessages();
  const { locale, saveLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const { isMobile } = useMobile();
  const [submenu, setSubmenu] = useState<'language' | 'theme'>();
  const router = useRouter();

  const navigate = (path: string) => {
    onClose?.();
    if (cloudMode) window.location.href = `${process.env.cloudUrl}${path}`;
    else router.push(path);
  };

  const menu = () => {
    const languageItems = Object.entries(languages).map(([value, { label }]) => (
      <Menu.Item
        key={value}
        label={label}
        role="menuitemradio"
        ariaChecked={locale === value}
        active={locale === value}
        onClick={() => {
          saveLocale(value);
          onClose?.();
        }}
      />
    ));
    const themeItems = (['light', 'dark'] as const).map(mode => (
      <Menu.Item
        key={mode}
        label={mode === 'light' ? 'Light' : 'Dark'}
        role="menuitemradio"
        ariaChecked={theme === mode}
        active={theme === mode}
        onClick={() => {
          setTheme(mode);
          onClose?.();
        }}
      />
    ));
    const openMenu = (event: MouseEvent<HTMLElement>, next?: typeof submenu) => {
      if (event.target instanceof Element && event.target.closest('[role="menuitemradio"]')) return;
      event.stopPropagation();
      setSubmenu(next);
    };
    const scroll = { maxHeight: 'min(300px, 70dvh)', overflowY: 'auto' as const };
    if (submenu) {
      return (
        <Menu key={submenu} ariaLabel={t(labels[submenu])} style={scroll}>
          <Menu.Item label={t(labels.back)} icon="arrow-left" onClick={event => openMenu(event)} />
          {submenu === 'language' ? languageItems : themeItems}
        </Menu>
      );
    }
    return (
      <Menu key="account" ariaLabel={user.username} style={{ minWidth: 200 }}>
        <Menu.Item label={t(labels.settings)} icon="cog" onClick={() => navigate('/settings')} />
        <Menu.Item
          label={t(labels.language)}
          icon="globe"
          onClick={event => openMenu(event, 'language')}
          customSubMenuContainerStyles={scroll}
          childItems={isMobile ? undefined : languageItems}
        />
        <Menu.Item
          label={t(labels.theme)}
          icon="palette"
          onClick={event => openMenu(event, 'theme')}
          childItems={isMobile ? undefined : themeItems}
        />
        {cloudMode && (
          <>
            <Menu.Item
              label={t(labels.documentation)}
              icon="external-link-alt"
              url={DOCS_URL}
              target="_blank"
              onClick={onClose}
            />
            <Menu.Item
              label={t(labels.support)}
              icon="question-circle"
              onClick={() => navigate('/settings/support')}
            />
          </>
        )}
        {!cloudMode && user.isAdmin && (
          <Menu.Item label={t(labels.admin)} icon="lock" onClick={() => navigate('/admin')} />
        )}
        <Menu.Divider />
        <Menu.Item label={t(labels.logout)} icon="signout" onClick={() => navigate('/logout')} />
      </Menu>
    );
  };

  return (
    <Dropdown
      placement="top-start"
      overlay={menu}
      onVisibleChange={open => {
        if (!open) setSubmenu(undefined);
      }}
    >
      <Button
        data-test="button-profile"
        variant="secondary"
        fill="text"
        aria-label={user.username}
        aria-haspopup="menu"
        title={showText ? undefined : user.username}
        style={{ width: '100%', minHeight: 40, justifyContent: 'flex-start' }}
      >
        <UserCircle size={16} style={{ flexShrink: 0 }} />
        {showText && (
          <span style={{ marginInlineStart: 12, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user.username}
          </span>
        )}
      </Button>
    </Dropdown>
  );
}
