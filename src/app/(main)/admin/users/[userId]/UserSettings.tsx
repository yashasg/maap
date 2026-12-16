import { ReportTabs } from '@/components/common/ReportTabs';
import { useMessages } from '@/components/hooks';
import { UserEditForm } from './UserEditForm';
import { UserTwoFactorSettings } from './UserTwoFactorSettings';
import { UserWebsites } from './UserWebsites';

export function UserSettings({ userId }: { userId: string }) {
  const { t, labels } = useMessages();

  return (
    <ReportTabs
      aria-label={t(labels.settings)}
      items={[
        {
          id: 'details',
          label: t(labels.details),
          content: (
            <div style={{ maxWidth: 500 }}>
              <UserEditForm userId={userId} />
            </div>
          ),
        },
        { id: 'websites', label: t(labels.websites), content: <UserWebsites userId={userId} /> },
        {
          id: 'security',
          label: t(labels.security),
          content: (
            <div style={{ maxWidth: 500 }}>
              <UserTwoFactorSettings userId={userId} />
            </div>
          ),
        },
      ]}
    />
  );
}
