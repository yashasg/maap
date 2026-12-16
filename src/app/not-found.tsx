'use client';
import { useMessages } from '@/components/hooks';

export default function NotFound() {
  const { t, labels } = useMessages();

  return (
    <div style={{ display: 'grid', placeItems: 'center', flexGrow: 1, minHeight: 600 }}>
      <h1>{t(labels.pageNotFound)}</h1>
    </div>
  );
}
