import { THEME_CONFIG } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';
import { useApp } from '@/store/app';

export type Theme = 'light' | 'dark';

function asTheme(value: unknown): Theme | undefined {
  return value === 'light' || value === 'dark' ? value : undefined;
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  useApp.setState({ theme });
}

function setTheme(theme: Theme) {
  localStorage.setItem('theme', theme);
  setItem(THEME_CONFIG, theme);
  applyTheme(theme);
}

function initTheme(preferred?: Theme, colorScheme: Theme | 'system' = 'system') {
  if (typeof window === 'undefined') return;
  // Share overrides are temporary; only explicit user choices update storage.
  const theme =
    preferred ??
    asTheme(localStorage.getItem('theme')) ??
    asTheme(getItem(THEME_CONFIG)) ??
    asTheme(colorScheme) ??
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(theme);
}

export function useTheme() {
  const theme = useApp(state => asTheme(state.theme) ?? 'light');
  return { theme, setTheme, initTheme };
}
