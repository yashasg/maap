import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { ErrorBoundary } from 'react-error-boundary';
import { expect, test, vi } from 'vitest';
import { clientComponent } from './clientComponent';

test('starts once on mount and commits the latest props on resolution without a reveal timer', async () => {
  const chunk = Promise.withResolvers<({ id }: { id: string }) => React.ReactElement>();
  const load = vi.fn(() => chunk.promise);
  const Page = clientComponent(load);
  expect(renderToString(<Page id="server" />)).toContain('role="status"');
  expect(load).not.toHaveBeenCalled();

  vi.useFakeTimers();
  try {
    const { rerender } = render(<Page id="old" />);
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.getByText('Loading')).toBeVisible();
    rerender(<Page id="new" />);
    await act(async () => {
      chunk.resolve(({ id }) => <h1>{id}</h1>);
    });
    expect(screen.getByRole('heading')).toHaveTextContent('new');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    rerender(<div />);
    rerender(<Page id="cached" />);
    expect(screen.getByRole('heading')).toHaveTextContent('cached');
    expect(load).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

test('a failed chunk reaches the route error boundary', async () => {
  const error = new Error('Chunk unavailable');
  const Page = clientComponent(async () => {
    throw error;
  });
  render(
    <ErrorBoundary fallbackRender={({ error }) => <div role="alert">{String(error)}</div>}>
      <Page />
    </ErrorBoundary>,
    { onCaughtError: vi.fn() },
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(error.message);
});
