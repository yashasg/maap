import { useState } from 'react';
import {
  useLoginQuery,
  useMessages,
  useUserWebsitesQuery,
  useWebsiteQuery,
} from '@/components/hooks';
import { Globe } from '@/components/icons';
import { type EntityPickerProps, EntitySelect } from './EntitySelect';

export function WebsiteSelect({
  websiteId,
  teamId,
  value,
  includeTeams,
  ...props
}: EntityPickerProps & {
  websiteId?: string;
  includeTeams?: boolean;
}) {
  const { t, labels, messages } = useMessages();
  const selectedId = websiteId ?? value;
  const { data: website, isPlaceholderData } = useWebsiteQuery(selectedId);
  const [search, setSearch] = useState('');
  const { user } = useLoginQuery();
  const { data, isLoading } = useUserWebsitesQuery(
    { userId: user?.id, teamId },
    { search, pageSize: 100, includeTeams: includeTeams || undefined },
    { urlPagination: false },
  );

  return (
    <EntitySelect
      {...props}
      selectedId={selectedId}
      selectedName={isPlaceholderData ? undefined : website?.name}
      options={data?.data ?? []}
      placeholder={props.placeholder || t(labels.selectWebsite)}
      isLoading={isLoading}
      icon={<Globe size={16} />}
      emptyMessage={t(messages.noResultsFound)}
      onSearch={setSearch}
    />
  );
}
