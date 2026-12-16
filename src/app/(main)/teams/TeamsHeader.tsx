import { PageHeader } from '@/components/common/PageHeader';
import { useLoginQuery, useMessages } from '@/components/hooks';
import { ROLES } from '@/lib/constants';
import { TeamsAddButton } from './TeamsAddButton';
import { TeamsJoinButton } from './TeamsJoinButton';

export function TeamsHeader({
  allowCreate = true,
  allowJoin = true,
}: {
  allowCreate?: boolean;
  allowJoin?: boolean;
}) {
  const { t, labels } = useMessages();
  const { user } = useLoginQuery();

  return (
    <PageHeader title={t(labels.teams)}>
      <div style={{ display: 'flex', gap: 12 }}>
        {allowJoin && <TeamsJoinButton />}
        {allowCreate && user.role !== ROLES.viewOnly && <TeamsAddButton />}
      </div>
    </PageHeader>
  );
}
