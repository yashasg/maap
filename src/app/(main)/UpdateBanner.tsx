import { Banner, Button } from '@grafana/ui';
import { useMessages } from '@/components/hooks';

export default function UpdateBanner({
  version,
  onView,
  onDismiss,
}: {
  version: string;
  onView: () => void;
  onDismiss: () => void;
}) {
  const { t, labels, messages } = useMessages();
  return (
    <div
      style={{
        position: 'fixed',
        top: 10,
        insetInline: 0,
        margin: 'auto',
        width: 'min(600px, 96%)',
        zIndex: 101,
      }}
    >
      <Banner variant="info" title={t(messages.newVersionAvailable, { version: `v${version}` })}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <Button onClick={onView}>{t(labels.viewDetails)}</Button>
          <Button variant="secondary" onClick={onDismiss}>
            {t(labels.dismiss)}
          </Button>
        </div>
      </Banner>
    </div>
  );
}
