import { Button, Dropdown, Menu } from '@grafana/ui';
import { useConfig, useLoginQuery, useMessages, useNavigation } from '@/components/hooks';
import { UserCircle } from '@/components/icons';
import { DOCS_URL } from '@/lib/constants';

export function SettingsButton() {
  const { t, labels } = useMessages();
  const { user } = useLoginQuery();
  const { router } = useNavigation();
  const { cloudMode } = useConfig();

  const handleAction = (url: string) => {
    if (cloudMode) {
      if (url === '/docs') {
        window.open(DOCS_URL, '_blank');
      } else {
        window.location.href = url;
      }
    } else {
      router.push(url);
    }
  };

  const menu = (
    <Menu ariaLabel={t(labels.settings)} size="sm">
      <Menu.Group label={user.username}>
        <Menu.Divider />
        <Menu.Item
          label={t(labels.settings)}
          icon="cog"
          onClick={() => handleAction('/settings')}
        />
        {!cloudMode && user.isAdmin && (
          <Menu.Item label={t(labels.admin)} icon="lock" onClick={() => handleAction('/admin')} />
        )}
        {cloudMode && (
          <>
            <Menu.Item
              label={t(labels.documentation)}
              icon="book"
              onClick={() => handleAction('/docs')}
            />
            <Menu.Item
              label={t(labels.support)}
              icon="question-circle"
              onClick={() => handleAction('/settings/support')}
            />
          </>
        )}
        <Menu.Divider />
        <Menu.Item
          label={t(labels.logout)}
          icon="signout"
          onClick={() => handleAction('/logout')}
        />
      </Menu.Group>
    </Menu>
  );

  return (
    <Dropdown overlay={menu} placement="bottom-end">
      <Button
        aria-label={t(labels.settings)}
        autoFocus={false}
        data-test="button-profile"
        fill="text"
        variant="secondary"
      >
        <UserCircle size={16} />
      </Button>
    </Dropdown>
  );
}
