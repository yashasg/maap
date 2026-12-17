import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import ar from '../../../public/intl/messages/ar-SA.json';
import { Pager } from './Pager';

test('uses the selected locale for totals and page numbers', () => {
  render(<Pager page="2" pageSize={100} count={1200} onPageChange={vi.fn()} />, {
    locale: 'ar-SA',
    messages: ar,
  });
  expect(screen.getByRole('status')).toHaveTextContent('صفحة ٢ من ١٢');
  expect(screen.getByText(/١٬٢٠٠/)).toBeVisible();
});

test('respects page boundaries for URL values and emits numeric pages', async () => {
  const props = { pageSize: '10', count: '11', onPageChange: vi.fn() };
  const { user, rerender } = render(<Pager {...props} page="1" />);
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(props.onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  rerender(<Pager {...props} page="2" />);
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Previous' }));
  expect(props.onPageChange).toHaveBeenLastCalledWith(1);
});
