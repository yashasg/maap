import { useState } from 'react';
import { useLinkQuery, useLinksQuery, useMessages } from '@/components/hooks';
import { Link } from '@/components/icons';
import { type EntityPickerProps, EntitySelect } from './EntitySelect';

export function LinkSelect({
  linkId,
  teamId,
  value,
  ...props
}: EntityPickerProps & { linkId?: string }) {
  const { t, labels, messages } = useMessages();
  const selectedId = linkId ?? value;
  const { data: link } = useLinkQuery(selectedId);
  const [search, setSearch] = useState('');
  const { data, isLoading } = useLinksQuery({ teamId }, { search, pageSize: 20 });

  return (
    <EntitySelect
      {...props}
      selectedId={selectedId}
      selectedName={link?.name}
      options={data?.data ?? []}
      placeholder={props.placeholder || t(labels.link)}
      isLoading={isLoading}
      icon={<Link size={16} />}
      emptyMessage={t(messages.noResultsFound)}
      onSearch={setSearch}
    />
  );
}
