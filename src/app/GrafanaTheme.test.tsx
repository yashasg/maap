import { Modal, Portal, useTheme2 } from '@grafana/ui';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { useTheme } from '@/components/hooks/useTheme';
import { GrafanaTheme } from './GrafanaTheme';
import { Providers } from './Providers';

test('the root shell has one portal and applies the saved mode before showing its children', async () => {
  const config = {
    cloudMode: false,
    privateMode: false,
    sessionDeletionEnabled: false,
    telemetryDisabled: true,
    updatesDisabled: true,
  };
  function Page() {
    const { isDark } = useTheme2();
    return <h1>{isDark ? 'Dark' : 'Light'}</h1>;
  }
  const app = (
    <Providers config={config} flags={{}}>
      <Page />
    </Providers>
  );
  localStorage.setItem('theme', 'dark');
  try {
    expect(renderToString(app).match(/id="grafana-portal-container"/g)).toHaveLength(1);
    render(app);
    expect(await screen.findByRole('heading', { name: 'Dark' })).toBeVisible();
    expect(document.querySelectorAll('#grafana-portal-container')).toHaveLength(1);
  } finally {
    localStorage.removeItem('theme');
  }
});

test('a portaled menu action stays inside its modal, while Escape and outside presses dismiss', async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  function Picker() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <Modal isOpen={open} onDismiss={() => setOpen(false)} title="Edit">
          <Portal>
            <div role="menu">
              <button type="button" role="menuitem" onClick={select}>
                Select
              </button>
            </div>
          </Portal>
        </Modal>
      </>
    );
  }
  render(
    <GrafanaTheme>
      <Picker />
    </GrafanaTheme>,
  );
  await user.click(screen.getByText('Open'));
  await user.click(screen.getByRole('menuitem', { name: 'Select' }));
  expect(select).toHaveBeenCalledOnce();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByText('Open'));
  await user.click(document.body);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('follows mode changes and reuses the stock Grafana themes', () => {
  const { result: mode } = renderHook(useTheme);
  const initial = mode.current.theme;
  try {
    act(() => mode.current.setTheme('light'));
    const { result } = renderHook(useTheme2, { wrapper: GrafanaTheme });
    const light = result.current;
    expect(light.isLight).toBe(true);
    const documentColor = (name: string) =>
      getComputedStyle(document.documentElement).getPropertyValue(`--gf-${name}`).trim();
    expect(documentColor('background-canvas')).toBe(light.colors.background.canvas);
    expect(documentColor('primary-contrastText')).toBe(light.colors.primary.contrastText);
    expect(documentColor('radius-default')).toBe(light.shape.radius.default);
    act(() => mode.current.setTheme('dark'));
    expect(result.current.isDark).toBe(true);
    expect(documentColor('background-canvas')).toBe(result.current.colors.background.canvas);
    expect(documentColor('action-selectedBorder')).toBe(
      result.current.colors.action.selectedBorder,
    );
    expect(documentColor('text-maxContrast')).toBe(result.current.colors.text.maxContrast);
    act(() => mode.current.setTheme('light'));
    expect(result.current).toBe(light);
  } finally {
    act(() => mode.current.setTheme(initial));
  }
});
