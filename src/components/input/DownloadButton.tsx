import { Button } from '@grafana/ui';
import Papa from 'papaparse';
import { useMessages } from '@/components/hooks';
import { Download } from '@/components/icons';

export function DownloadButton({
  filename = 'data',
  data,
}: {
  filename?: string;
  data?: any;
  onClick?: () => void;
}) {
  const { t, labels } = useMessages();
  const label = t(labels.download);

  const handleClick = () => {
    downloadCsv(`${filename}.csv`, Papa.unparse(data));
  };

  return (
    <Button
      aria-label={label}
      disabled={!data || data.length === 0}
      fill="text"
      tooltip={label}
      variant="secondary"
      onClick={handleClick}
    >
      <Download size={16} />
    </Button>
  );
}

function downloadCsv(filename: string, data: any) {
  const blob = new Blob([data], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();

  URL.revokeObjectURL(url);
}
