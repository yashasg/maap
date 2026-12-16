'use client';
import { Text } from '@grafana/ui';
import { useMessages } from '@/components/hooks';

export default function NotFound() {
  const { t, labels } = useMessages();

  return (
    <div style={{ display: 'grid', placeItems: 'center', flexGrow: 1, minHeight: 600 }}>
      <Text element="h1">{t(labels.pageNotFound)}</Text>
    </div>
  );
}
