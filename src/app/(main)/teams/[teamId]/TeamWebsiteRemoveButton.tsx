import { Button } from '@grafana/ui';
import { useDeleteQuery, useMessages } from '@/components/hooks';

export function TeamWebsiteRemoveButton({ teamId, websiteId, onSave }) {
  const { t, labels, getErrorMessage } = useMessages();
  const { mutate, isPending, error } = useDeleteQuery(`/teams/${teamId}/websites/${websiteId}`);

  return (
    <>
      <Button
        fill="text"
        icon="times"
        disabled={isPending}
        aria-busy={isPending}
        onClick={() => mutate(null, { onSuccess: () => onSave() })}
      >
        {t(labels.remove)}
      </Button>
      {error && <span role="alert">{getErrorMessage(error)}</span>}
    </>
  );
}
