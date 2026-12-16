'use client';
import { UserHeader } from '@/app/(main)/admin/users/[userId]/UserHeader';
import { Panel } from '@/components/common/Panel';
import { UserProvider } from './UserProvider';
import { UserSettings } from './UserSettings';

export function UserPage({ userId }: { userId: string }) {
  return (
    <UserProvider userId={userId}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <UserHeader />
        <Panel>
          <UserSettings userId={userId} />
        </Panel>
      </div>
    </UserProvider>
  );
}
