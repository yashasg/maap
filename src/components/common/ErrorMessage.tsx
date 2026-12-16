import { useMessages } from '@/components/hooks';
import { AlertTriangle } from '@/components/icons';

export function ErrorMessage() {
  const { t, messages } = useMessages();

  return (
    <div
      role="alert"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}
    >
      <AlertTriangle size={16} />
      {t(messages.error)}
    </div>
  );
}
