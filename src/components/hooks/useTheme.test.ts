import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useApp } from '@/store/app';
import { useTheme } from './useTheme';

afterEach(() => {
  localStorage.removeItem('theme');
  localStorage.removeItem('umami.theme');
  document.documentElement.classList.remove('dark');
  delete document.documentElement.dataset.theme;
  useApp.setState({ theme: 'light' });
});

test('resolves existing preferences and restores them after a temporary share override', () => {
  const { result } = renderHook(useTheme);
  localStorage.setItem('umami.theme', '"dark"');
  act(() => result.current.initTheme());
  expect(result.current.theme).toBe('dark');
  localStorage.setItem('theme', 'light');
  act(() => result.current.initTheme());
  expect(result.current.theme).toBe('light');
  act(() => result.current.setTheme('dark'));
  act(() => result.current.initTheme('light', 'system'));
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(localStorage.getItem('theme')).toBe('dark');
  expect(localStorage.getItem('umami.theme')).toBe('"dark"');
  act(() => result.current.initTheme(undefined, 'system'));
  expect(document.documentElement).toHaveClass('dark');
  expect(result.current.theme).toBe('dark');
});

test('uses system mode when preferences are missing or invalid', () => {
  const { result } = renderHook(useTheme);
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  vi.spyOn(window, 'matchMedia').mockReturnValue({ ...dark, matches: true });
  localStorage.setItem('theme', 'invalid');
  act(() => result.current.initTheme());
  expect(result.current.theme).toBe('dark');
  act(() => result.current.initTheme(undefined, 'light'));
  expect(result.current.theme).toBe('light');
  expect(localStorage.getItem('umami.theme')).toBeNull();
});
