import { Button, Stack } from '@grafana/ui';
import type { ReactNode } from 'react';
import { Monitor, Moon, Sun } from '@/components/icons';

export type ThemeMode = 'light' | 'dark' | 'system';

export function ThemeModeSelector({
  value,
  onChange,
  includeSystem = false,
}: {
  value?: ThemeMode;
  onChange: (value: ThemeMode) => void;
  includeSystem?: boolean;
}) {
  const options: { id: ThemeMode; icon: ReactNode; label: string }[] = [
    { id: 'light', icon: <Sun size={16} />, label: 'Light' },
    ...(includeSystem
      ? [{ id: 'system' as const, icon: <Monitor size={16} />, label: 'System' }]
      : []),
    { id: 'dark', icon: <Moon size={16} />, label: 'Dark' },
  ];

  return (
    <Stack>
      {options.map(({ id, icon, label }) => (
        <Button
          key={id}
          variant={value === id ? 'primary' : 'secondary'}
          onClick={() => onChange(id)}
          aria-pressed={value === id}
          aria-label={label}
        >
          {icon}
        </Button>
      ))}
    </Stack>
  );
}
