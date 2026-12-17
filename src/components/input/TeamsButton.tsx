import { Button, Dropdown, Menu } from '@grafana/ui';
import { useLoginQuery, useMessages, useMobile, useNavigation } from '@/components/hooks';
import { ChevronRight, User, Users } from '@/components/icons';
import { LAST_TEAM_CONFIG } from '@/lib/constants';
import { removeItem } from '@/lib/storage';

export function TeamsButton({
  compact = false,
  collapseOnPhone = false,
}: {
  compact?: boolean;
  collapseOnPhone?: boolean;
}) {
  const { user } = useLoginQuery();
  const { t, labels } = useMessages();
  const { teamId, router } = useNavigation();
  const { isPhone, breakpoint } = useMobile();
  const iconOnly = collapseOnPhone && breakpoint === 'base';
  const team = user?.teams?.find(({ id }) => id === teamId);
  const label = teamId ? team?.name : user.username;
  const name = label ? `${t(labels.teams)}: ${label}` : t(labels.teams);
  const cloudMode = !!process.env.cloudMode;

  const getUrl = (url: string) => {
    return cloudMode ? `${process.env.cloudUrl}${url}` : url;
  };

  const handleNavigate = (url: string) => {
    if (cloudMode) {
      window.location.href = url;
    } else {
      router.push(url);
    }
  };

  const handleUserAction = () => {
    removeItem(LAST_TEAM_CONFIG);
    if (cloudMode) {
      window.location.href = '/';
    } else {
      router.push('/');
    }
  };

  const menu = (
    <Menu ariaLabel={t(labels.teams)} size="sm" style={{ minWidth: 300 }}>
      <Menu.Group label={t(labels.myAccount)}>
        <Menu.Item
          label={user.username}
          role="menuitemradio"
          icon="user"
          active={!teamId}
          ariaChecked={!teamId}
          onClick={handleUserAction}
        />
      </Menu.Group>
      <Menu.Divider />
      <Menu.Group label={t(labels.teams)}>
        {user?.teams?.map(({ id, name, billingStatus }) => (
          <Menu.Item
            key={id}
            label={name}
            icon={billingStatus === 'past_due' ? 'exclamation-triangle' : 'users-alt'}
            iconColor={billingStatus === 'past_due' ? 'var(--gf-warning-text)' : undefined}
            role="menuitemradio"
            active={id === teamId}
            ariaChecked={id === teamId}
            onClick={() => handleNavigate(getUrl(`/teams/${id}`))}
          />
        ))}
        <Menu.Divider />
        <Menu.Item
          label={t(labels.teamSettings)}
          icon="arrow-right"
          onClick={() => handleNavigate(getUrl('/settings/teams'))}
        />
      </Menu.Group>
    </Menu>
  );

  return (
    <Dropdown overlay={menu} placement="bottom-start">
      <Button
        fill="text"
        variant="secondary"
        aria-label={name}
        aria-haspopup="menu"
        title={iconOnly ? name : undefined}
        style={iconOnly ? { minWidth: 44, minHeight: 44, justifyContent: 'center' } : undefined}
      >
        {iconOnly ? (
          <Users size={16} aria-hidden />
        ) : (
          <span
            style={{
              alignItems: 'center',
              display: 'flex',
              gap: 8,
              maxWidth: compact ? 160 : 200,
              minWidth: isPhone ? 100 : compact ? 140 : 200,
            }}
          >
            <span aria-hidden="true" style={{ display: 'inline-flex' }}>
              {teamId ? <Users size={16} /> : <User size={16} />}
            </span>
            <span
              style={{
                flex: 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {label}
            </span>
            <span aria-hidden="true" style={{ display: 'inline-flex', transform: 'rotate(90deg)' }}>
              <ChevronRight size={16} />
            </span>
          </span>
        )}
      </Button>
    </Dropdown>
  );
}
