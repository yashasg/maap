import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { ReportTabs } from './ReportTabs';

test('moves focus without mounting inactive reports and activates by keyboard', async () => {
  const user = userEvent.setup();
  const query = vi.fn();
  function First() {
    query();
    return <div>First report</div>;
  }
  render(
    <ReportTabs
      aria-label="Pages"
      defaultValue="url"
      items={[
        { id: 'path', label: <strong>Path</strong>, content: <First /> },
        { id: 'url', label: 'URL', content: 'Second report' },
      ]}
    />,
  );
  const path = screen.getByRole('tab', { name: 'Path' });
  const url = screen.getByRole('tab', { name: 'URL', selected: true });
  expect(screen.getByRole('tablist', { name: 'Pages' })).toBeVisible();
  await user.tab();
  expect(url).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(path).toHaveFocus();
  expect(query).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(path).toHaveFocus();
  expect(screen.getByRole('tabpanel', { name: 'Path' })).toHaveTextContent('First report');
  expect(screen.queryByText('Second report')).not.toBeInTheDocument();
  await user.keyboard('{End} ');
  expect(screen.getByRole('tabpanel', { name: 'URL' }).id).toBe(url.getAttribute('aria-controls'));
  expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
});

test('wraps in visual order in RTL without changing selection', async () => {
  const user = userEvent.setup();
  render(
    <ReportTabs
      aria-label="Reports"
      items={['Path', 'URL', 'Events'].map(id => ({ id, label: id, content: id }))}
    />,
  );
  screen.getByRole('tablist').style.direction = 'rtl';
  await user.tab();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('tab', { name: 'Events' })).toHaveFocus();
  await user.keyboard('{ArrowLeft}{ArrowLeft}');
  expect(screen.getByRole('tab', { name: 'URL' })).toHaveFocus();
  await user.keyboard('{Home}');
  expect(screen.getByRole('tab', { name: 'Path', selected: true })).toHaveFocus();
});

test('controlled selection stays with the parent and falls back when a tab loses access', async () => {
  const onChange = vi.fn();
  const items = [
    { id: 'activity', label: 'Activity', content: 'Actions' },
    { id: 'replays', label: 'Replays', content: 'Recordings' },
  ];
  const props = { items, value: 'replays', onChange, 'aria-label': 'Session' };
  const { rerender } = render(<ReportTabs {...props} />);
  await userEvent.click(screen.getByRole('tab', { name: 'Activity' }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith('activity');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Recordings');
  rerender(<ReportTabs {...props} items={items.slice(0, 1)} />);
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Actions');
});
