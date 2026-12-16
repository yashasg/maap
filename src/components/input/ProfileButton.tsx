import { Button, Dropdown, Menu } from '@grafana/ui';
import { useLoginQuery, useMessages, useNavigation } from '@/components/hooks';
import { UserCircle } from '@/components/icons';

export function ProfileButton() {
  const { t, labels } = useMessages();
  const { user } = useLoginQuery();
  const { renderUrl, router } = useNavigation();

  const menu = (
    <Menu ariaLabel={t(labels.profile)} size="sm">
      <Menu.Group label={user.username}>
        <Menu.Divider />
        <Menu.Item
          label={t(labels.profile)}
          icon="user"
          onClick={() => router.push(renderUrl('/settings/profile'))}
        />
        {user.isAdmin && !process.env.cloudMode && (
          <Menu.Item label={t(labels.admin)} icon="lock" onClick={() => router.push('/admin')} />
        )}
        <Menu.Divider />
        <Menu.Item label={t(labels.logout)} icon="signout" onClick={() => router.push('/logout')} />
      </Menu.Group>
    </Menu>
  );

  return (
    <Dropdown overlay={menu} placement="bottom-end">
      <Button
        aria-label={t(labels.profile)}
        data-test="button-profile"
        fill="text"
        variant="secondary"
      >
        <UserCircle size={16} />
      </Button>
    </Dropdown>
  );
}
