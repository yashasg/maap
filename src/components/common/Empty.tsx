import { useMessages } from '@/components/hooks';

export interface EmptyProps {
  message?: string;
}

export function Empty({ message }: EmptyProps) {
  const { t, messages } = useMessages();

  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        color: 'var(--gf-text-secondary)',
        width: '100%',
        height: '100%',
        minHeight: 70,
        flexGrow: 1,
      }}
    >
      {message || t(messages.noDataAvailable)}
    </div>
  );
}
