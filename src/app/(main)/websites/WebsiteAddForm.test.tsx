import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { WebsiteAddForm } from './WebsiteAddForm';

const mockMutateAsync = vi.fn();

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useUpdateQuery: () => ({ mutateAsync: mockMutateAsync, error: null, isPending: false }),
  };
});

beforeEach(() => {
  mockMutateAsync.mockReset();
});

test('switching to a website clears the store URL, requires a domain and retains a failed draft', async () => {
  const { user } = render(<WebsiteAddForm />);
  await user.type(screen.getByLabelText('Name'), 'Docs');
  await user.type(screen.getByLabelText('App Store URL (optional)'), 'app.ios');
  await user.selectOptions(screen.getByLabelText('Platform'), 'website');
  const domain = screen.getByLabelText('Domain');
  expect(domain).toHaveValue('');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Required');
  expect(mockMutateAsync).not.toHaveBeenCalled();
  mockMutateAsync.mockRejectedValueOnce(new Error('Could not create website'));
  await user.type(domain, 'docs.example.org');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not create website');
  expect(domain).toHaveValue('docs.example.org');
});

test('marks the native store URL optional and submits the platform fallback', async () => {
  mockMutateAsync.mockResolvedValue({ id: 'app-1' });
  const { user } = render(<WebsiteAddForm closeOnSave={false} />);

  expect(screen.getByLabelText('App Store URL (optional)')).not.toBeRequired();
  expect(screen.getByText('Leave blank to use the default iOS app icon.')).toBeInTheDocument();

  await user.type(screen.getByLabelText('Name'), 'Docs');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() =>
    expect(mockMutateAsync).toHaveBeenCalledWith({
      name: 'Docs',
      domain: 'app.ios',
    }),
  );
});

test('focuses and announces the first invalid field after submission', async () => {
  const { user } = render(<WebsiteAddForm closeOnSave={false} />);

  await user.click(screen.getByRole('button', { name: 'Save' }));

  const name = screen.getByLabelText('Name');
  await waitFor(() => expect(name).toHaveFocus());
  expect(name).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('alert')).toHaveTextContent('Required');
  expect(mockMutateAsync).not.toHaveBeenCalled();
});
