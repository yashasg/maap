import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Modal, Toggletip } from '@grafana/ui';
import { render, screen } from '@testing-library/react';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { expect, test, vi } from 'vitest';
import configure from '../../next.config';

test('stock Grafana overlays render the bundled close icon without fetching it', async () => {
  const resolve = createRequire(import.meta.url).resolve;
  expect(createRequire(resolve('@grafana/ui')).resolve('react-inlinesvg')).toBe(
    resolve('react-inlinesvg'),
  );
  const { env } = configure(PHASE_PRODUCTION_BUILD);
  const svg = readFileSync('public/grafana/img/icons/unicons/times.svg', 'utf8');
  const icon = new DOMParser().parseFromString(svg, 'image/svg+xml');
  vi.stubEnv('basePath', '/analytics');
  vi.stubEnv('grafanaCloseIcon', env?.grafanaCloseIcon);
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
  try {
    const { GrafanaTheme } = await import('./GrafanaTheme');
    for (const overlay of [
      <Modal key="modal" title="Edit" isOpen onDismiss={vi.fn()}>
        Content
      </Modal>,
      <Toggletip key="tip" show content="Help">
        <button type="button">Info</button>
      </Toggletip>,
    ]) {
      const { unmount } = render(<GrafanaTheme>{overlay}</GrafanaTheme>);
      const close = await screen.findByRole('button', { name: 'Close' });
      expect(fetch).not.toHaveBeenCalled();
      expect(close.querySelector('svg path')).toHaveAttribute(
        'd',
        icon.querySelector('path')?.getAttribute('d'),
      );
      unmount();
    }
  } finally {
    vi.unstubAllEnvs();
  }
});
