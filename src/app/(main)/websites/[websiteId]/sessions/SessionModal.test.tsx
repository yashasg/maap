import { act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { setShareData } from '@/store/app';
import { getTestRouter } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { ReplayModal } from '../replays/ReplayModal';
import { SessionModal } from './SessionModal';
import { SessionProfileModal } from './SessionProfileModal';

vi.mock('./SessionProfile', () => ({
  SessionProfile: ({ sessionId, showReplays = true }) => (
    <div>
      {sessionId}
      {showReplays && ' with replays'}
    </div>
  ),
}));
vi.mock('../replays/[replayId]/ReplayPlayback', () => ({
  ReplayPlayback: ({ replayId }) => <div>{replayId}</div>,
}));

afterEach(() => setShareData(null, null));

test('guards shared session details and dismisses without dropping filters', async () => {
  setShareData({ parameters: { events: true, sessions: false } }, null);
  const { user } = render(<SessionModal websiteId="site" />, {
    route: '/share/public/events?session=abc&date=7day',
  });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  act(() => setShareData({ parameters: { events: true, sessions: true } }, null));
  expect(await screen.findByText('abc')).toBeVisible();
  expect(screen.queryByText(/with replays/)).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(getTestRouter().replace).toHaveBeenCalledExactlyOnceWith(
    '/share/public/events?date=7day',
    { scroll: false },
  );
});

test('closing an intercepted session restores the sessions route', async () => {
  const { user } = render(<SessionProfileModal websiteId="site" sessionId="abc" />, {
    route: '/websites/site/sessions/abc?date=30day&session=abc',
  });
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(getTestRouter().replace).toHaveBeenCalledExactlyOnceWith(
    '/websites/site/sessions?date=30day',
    { scroll: false },
  );
});

test('a replay backdrop dismisses only the replay query parameter', async () => {
  const { user } = render(<ReplayModal websiteId="site" />, {
    route: '/websites/site/replays?replay=abc&minDuration=10',
  });
  expect(screen.getByRole('dialog')).toHaveTextContent('abc');
  await user.click(document.body);
  expect(getTestRouter().push).toHaveBeenCalledExactlyOnceWith(
    '/websites/site/replays?minDuration=10',
  );
});
