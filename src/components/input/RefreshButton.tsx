import { Button, Spinner } from '@grafana/ui';
import { useDateRange, useMessages } from '@/components/hooks';
import { RefreshCw } from '@/components/icons';
import { setWebsiteDateRange } from '@/store/websites';

export function RefreshButton({
  websiteId,
  isLoading,
}: {
  websiteId: string;
  isLoading?: boolean;
}) {
  const { t, labels } = useMessages();
  const { dateRange } = useDateRange();
  const label = t(labels.refresh);

  function handleClick() {
    if (!isLoading && dateRange) {
      setWebsiteDateRange(websiteId, dateRange);
    }
  }

  return (
    <Button
      aria-label={label}
      disabled={isLoading}
      fill="text"
      tooltip={label}
      variant="secondary"
      onClick={handleClick}
    >
      {isLoading ? <Spinner inline size="sm" /> : <RefreshCw size={16} />}
    </Button>
  );
}
