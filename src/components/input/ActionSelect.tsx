import { getInputStyles, useTheme2 } from '@grafana/ui';
import type { ComponentPropsWithRef } from 'react';
import { useMessages } from '@/components/hooks';

export interface ActionSelectProps
  extends Omit<ComponentPropsWithRef<'select'>, 'value' | 'onChange' | 'children'> {
  value?: string;
  onChange?: (value: string) => void;
}

export function ActionSelect({ value = 'path', onChange, className, ...props }: ActionSelectProps) {
  const { t, labels } = useMessages();
  const input = getInputStyles({ theme: useTheme2() }).input;

  return (
    <select
      {...props}
      className={[input, className].filter(Boolean).join(' ')}
      value={value}
      onChange={event => onChange?.(event.currentTarget.value)}
    >
      <option value="path">{t(labels.viewedPage)}</option>
      <option value="event">{t(labels.triggeredEvent)}</option>
    </select>
  );
}
