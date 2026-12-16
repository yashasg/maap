import { act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { setTestUrl } from '@/test/navigation';
import StandaloneSharePage from './page';

vi.mock('@/app/not-found', () => ({ default: () => <h1>Page not found</h1> }));
vi.mock('./[slug]/[[...path]]/SharePage', () => ({ SharePage: () => null }));
vi.mock('./ShareProvider', () => ({
  ShareProvider: ({ slug }: { slug: string }) => <div>{slug}</div>,
}));

test('hydrates the static share shell at a deep link and follows slug and bare-path changes', async () => {
  setTestUrl('/share');
  const container = document.createElement('div');
  container.innerHTML = renderToString(<StandaloneSharePage />);
  expect(container.querySelector('[role="status"]')).toHaveAccessibleName('Loading');
  expect(container).toHaveTextContent('Loading');

  setTestUrl('/share/alpha/events');
  const onRecoverableError = vi.fn();
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(container, <StandaloneSharePage />, { onRecoverableError });
  });
  try {
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.textContent).toBe('alpha');
    setTestUrl('/share/beta');
    act(() => root.render(<StandaloneSharePage />));
    expect(container.textContent).toBe('beta');
    setTestUrl('/share');
    act(() => root.render(<StandaloneSharePage />));
    expect(container.textContent).toBe('Page not found');
  } finally {
    act(() => root.unmount());
  }
});
