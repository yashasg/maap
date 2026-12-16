import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { UserSecurityPage } from './UserSecurityPage';

const mockUseConfig = vi.fn();
const mockUseTwoFactorStatusQuery = vi.fn();

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useConfig: () => mockUseConfig(),
    useMessages: () => ({
      t: (value: string) => value,
      labels: {
        security: 'Security',
        password: 'Password',
        changePassword: 'Change password',
        twoFactorAuth: 'Two-factor authentication',
        twoFactorActive: 'Active',
        twoFactorStatusNotConfigured: 'Not configured',
        twoFactorEnable: 'Enable',
      },
      messages: {
        twoFactorUserDescription: 'Protect your account with two-factor authentication.',
        twoFactorRequiredMessage: 'Required by policy',
        twoFactorActiveDescription: 'Active',
      },
    }),
    useTwoFactorStatusQuery: () => mockUseTwoFactorStatusQuery(),
  };
});

vi.mock('./PasswordChangeButton', () => ({
  PasswordChangeButton: () => <button data-test="password-change-button">Change password</button>,
}));

vi.mock('@/components/modals/TwoFactorSetupModal', () => ({
  TwoFactorSetupModal: () => <div role="dialog" aria-label="Setup" />,
}));
vi.mock('@/components/modals/TwoFactorDisableModal', () => ({
  TwoFactorDisableModal: () => <div role="dialog" aria-label="Disable" />,
}));

test.each([
  [false, 'Setup'],
  [true, 'Disable'],
] as const)('opens the right flow with the keyboard when enabled=%s', async (isEnabled, action) => {
  mockUseConfig.mockReturnValue({ cloudMode: false });
  mockUseTwoFactorStatusQuery.mockReturnValue({ data: { isConfigured: true, isEnabled } });
  const { user } = render(<UserSecurityPage />);
  screen.getByRole('switch', { name: 'Enable' }).focus();
  await user.keyboard(' ');
  expect(screen.getByRole('dialog', { name: action })).toBeInTheDocument();
});

test('does not let an account disable required two-factor authentication', () => {
  mockUseConfig.mockReturnValue({ cloudMode: false });
  mockUseTwoFactorStatusQuery.mockReturnValue({
    data: { isConfigured: true, isEnabled: true, isRequired: true },
  });
  render(<UserSecurityPage />);
  const toggle = screen.getByRole('switch', { name: 'Enable' });
  expect(toggle).toBeDisabled();
  expect(toggle).toBeChecked();
  expect(screen.getByText('Required by policy')).toBeVisible();
});

test('renders password change panel and 2fa panel when cloudMode is disabled', () => {
  mockUseConfig.mockReturnValue({ cloudMode: false });
  mockUseTwoFactorStatusQuery.mockReturnValue({
    data: { isEnabled: false, isRequired: false, isConfigured: true },
    isLoading: false,
  });

  render(<UserSecurityPage />);

  expect(screen.getByText('Security')).toBeInTheDocument();
  expect(screen.getByText('Password')).toBeInTheDocument();
  expect(screen.getByTestId('password-change-button')).toBeInTheDocument();
  expect(screen.getByText('Two-factor authentication')).toBeInTheDocument();
});

test('hides password panel when cloudMode is enabled', () => {
  mockUseConfig.mockReturnValue({ cloudMode: true });
  mockUseTwoFactorStatusQuery.mockReturnValue({
    data: { isEnabled: false, isRequired: false, isConfigured: true },
    isLoading: false,
  });

  render(<UserSecurityPage />);

  expect(screen.queryByTestId('password-change-button')).not.toBeInTheDocument();
  expect(screen.getByText('Two-factor authentication')).toBeInTheDocument();
});
