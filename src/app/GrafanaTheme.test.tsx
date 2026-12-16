import { Modal, Portal, useTheme2 } from '@grafana/ui';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTheme } from '@umami/react-zen';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import { GrafanaTheme } from './GrafanaTheme';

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
  const initial = useTheme.getState().theme;
  try {
    useTheme.setState({ theme: 'light' });
    const { result } = renderHook(useTheme2, { wrapper: GrafanaTheme });
    const light = result.current;
    expect(light.isLight).toBe(true);
    act(() => useTheme.setState({ theme: 'dark' }));
    expect(result.current.isDark).toBe(true);
    act(() => useTheme.setState({ theme: 'light' }));
    expect(result.current).toBe(light);
  } finally {
    act(() => useTheme.setState({ theme: initial }));
  }
});
