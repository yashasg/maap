import { useState } from 'react';
import { useBoardQuery, useBoardsQuery, useMessages } from '@/components/hooks';
import { LayoutDashboard } from '@/components/icons';
import { type EntityPickerProps, EntitySelect } from './EntitySelect';

export function BoardSelect({
  boardId,
  teamId,
  value,
  ...props
}: EntityPickerProps & { boardId?: string }) {
  const { t, messages, labels } = useMessages();
  const selectedId = boardId ?? value;
  const { data: board, isPlaceholderData } = useBoardQuery(selectedId);
  const [search, setSearch] = useState('');
  const { data, isLoading } = useBoardsQuery({ teamId }, { search, pageSize: 20 });

  return (
    <EntitySelect
      {...props}
      selectedId={selectedId}
      selectedName={isPlaceholderData ? undefined : board?.name}
      options={data?.data ?? []}
      placeholder={props.placeholder || t(labels.boards)}
      isLoading={isLoading}
      icon={<LayoutDashboard size={16} />}
      emptyMessage={t(messages.noResultsFound)}
      onSearch={setSearch}
    />
  );
}
