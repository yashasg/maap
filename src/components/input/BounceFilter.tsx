'use client';
import { Checkbox } from '@grafana/ui';
import { useMessages } from '@/components/hooks/useMessages';
import { useNavigation } from '@/components/hooks/useNavigation';

export function BounceFilter() {
  const { router, query, updateParams } = useNavigation();
  const { t, labels } = useMessages();
  const isSelected = query.excludeBounce === 'true';

  const handleChange = (value: boolean) => {
    if (value) {
      router.push(updateParams({ excludeBounce: 'true' }));
    } else {
      router.push(updateParams({ excludeBounce: undefined }));
    }
  };

  return (
    <Checkbox
      value={isSelected}
      label={t(labels.excludeBounce)}
      onChange={event => handleChange(event.currentTarget.checked)}
    />
  );
}
