import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FilterLink } from './FilterLink';
import { LinkButton } from './LinkButton';

test('keeps link destinations, test hooks and click cancellation on a single anchor', async () => {
  const onPress = vi.fn();
  const { user } = render(
    <>
      <LinkButton
        href="/websites?view=list"
        data-test="apps"
        onClick={event => event.preventDefault()}
        onPress={onPress}
      >
        Apps
      </LinkButton>
      <LinkButton href="https://example.com/help" asAnchor target="_blank">
        Help
      </LinkButton>
    </>,
  );
  expect(screen.getByRole('link', { name: 'Help' })).toHaveAttribute('target', '_blank');
  const link = screen.getByRole('link', { name: 'Apps' });
  expect(link).toHaveAttribute('href', '/websites?view=list');
  expect(link).toBe(screen.getByTestId('apps'));
  await user.click(link);
  expect(onPress).not.toHaveBeenCalled();
});

test('keeps query parameters and exposes the separate external destination by keyboard', async () => {
  const { user } = render(
    <FilterLink type="path" value="/a&b" externalUrl="https://example.com/a&b" />,
    { route: '/websites?view=path' },
  );
  await user.tab();
  expect(screen.getByRole('link', { name: '/a&b' })).toHaveFocus();
  expect(document.activeElement).toHaveAttribute('href', '/websites?view=path&path=eq.%2Fa%26b');
  await user.tab();
  expect(screen.getByRole('link', { name: 'https://example.com/a&b' })).toHaveFocus();
});
