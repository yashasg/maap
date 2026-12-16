import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { PixelAddButton } from '@/app/(main)/pixels/PixelAddButton';
import { PixelEditForm } from '@/app/(main)/pixels/PixelEditForm';
import { render, screen } from '@/test/render';
import { LinkAddButton } from './LinkAddButton';
import { LinkEditForm } from './LinkEditForm';

const mutate = vi.fn();
vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useConfig: () => ({ linksUrl: 'https://go.example', pixelsUrl: 'https://pixel.example' }),
  useLinkQuery: () => ({ data: { name: 'Release', slug: 'launch', url: 'https://example.com' } }),
  usePixelQuery: () => ({ data: { name: 'Opened', slug: 'original' } }),
}));
vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: () => ({ mutate }),
}));

test.each([LinkAddButton, PixelAddButton])('renders the create form on the opening click', Add => {
  render(<Add />);
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByLabelText('Name')).toBeVisible();
});

test('rejects a self-link and submits a corrected destination with the current slug', async () => {
  mutate.mockClear();
  const { user } = render(<LinkEditForm linkId="id" />);
  const target = screen.getByDisplayValue('https://example.com');
  await user.clear(target);
  await user.type(target, 'https://go.example/launch');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(target).toHaveAttribute('aria-invalid', 'true');
  expect(mutate).not.toHaveBeenCalled();
  await user.clear(target);
  await user.type(target, 'https://example.com/next');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(mutate).toHaveBeenCalledWith(
    { name: 'Release', slug: 'launch', url: 'https://example.com/next' },
    expect.any(Object),
  );
});

test('the regenerated pixel slug in the preview matches the saved value', async () => {
  mutate.mockClear();
  const { user } = render(<PixelEditForm pixelId="id" />);
  const preview = screen.getByDisplayValue<HTMLInputElement>('https://pixel.example/original');
  await user.click(screen.getByRole('button', { name: 'Regenerate' }));
  expect(mutate).not.toHaveBeenCalled();
  expect(preview.value).toMatch(/^https:\/\/pixel\.example\/.{9}$/);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(mutate).toHaveBeenCalledWith(
    { name: 'Opened', slug: preview.value.split('/').at(-1) },
    expect.any(Object),
  );
});
