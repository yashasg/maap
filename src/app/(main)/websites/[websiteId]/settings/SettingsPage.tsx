'use client';
import { Text } from '@grafana/ui';
import { useMessages } from '@/components/hooks';
import { WebsiteSettings } from './WebsiteSettings';

export function SettingsPage({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
        maxWidth: '800px',
        marginInline: 'auto',
      }}
    >
      <Text element="h2">{t(labels.settings)}</Text>
      <WebsiteSettings websiteId={websiteId} />
    </div>
  );
}
