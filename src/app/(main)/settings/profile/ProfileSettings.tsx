import { useLoginQuery, useMessages } from '@/components/hooks';
import { ROLES } from '@/lib/constants';

export function ProfileSettings() {
  const { user } = useLoginQuery();
  const { t, labels } = useMessages();

  if (!user) {
    return null;
  }

  const { username, role } = user;

  const renderRole = (value: string) => {
    if (value === ROLES.user) {
      return t(labels.user);
    }
    if (value === ROLES.admin) {
      return t(labels.admin);
    }
    if (value === ROLES.viewOnly) {
      return t(labels.viewOnly);
    }

    return t(labels.unknown);
  };

  return (
    <dl style={{ display: 'grid', gap: 24 }}>
      <div>
        <dt>{t(labels.username)}</dt>
        <dd>{username}</dd>
      </div>
      <div>
        <dt>{t(labels.role)}</dt>
        <dd>{renderRole(role)}</dd>
      </div>
    </dl>
  );
}
