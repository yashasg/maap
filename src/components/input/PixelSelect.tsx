import { useState } from 'react';
import { useMessages, usePixelQuery, usePixelsQuery } from '@/components/hooks';
import { Grid2x2 } from '@/components/icons';
import { type EntityPickerProps, EntitySelect } from './EntitySelect';

export function PixelSelect({
  pixelId,
  teamId,
  value,
  ...props
}: EntityPickerProps & { pixelId?: string }) {
  const { t, labels, messages } = useMessages();
  const selectedId = pixelId ?? value;
  const { data: pixel } = usePixelQuery(selectedId);
  const [search, setSearch] = useState('');
  const { data, isLoading } = usePixelsQuery({ teamId }, { search, pageSize: 20 });

  return (
    <EntitySelect
      {...props}
      selectedId={selectedId}
      selectedName={pixel?.name}
      options={data?.data ?? []}
      placeholder={props.placeholder || t(labels.pixel)}
      isLoading={isLoading}
      icon={<Grid2x2 size={16} />}
      emptyMessage={t(messages.noResultsFound)}
      onSearch={setSearch}
    />
  );
}
