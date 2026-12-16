import { useTheme } from '@/components/hooks/useTheme';
import { ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export function ThemeSetting() {
  const { theme, setTheme } = useTheme();

  return (
    <ThemeModeSelector value={theme} onChange={value => value !== 'system' && setTheme(value)} />
  );
}
