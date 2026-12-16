'use client';
import { useTheme2 } from '@grafana/ui';
import { useShare } from '@/components/hooks';
import { Logo } from '@/components/svg';

const LOGO_SIZE = { sm: 24, md: 32, lg: 40 };
const TEXT_SIZE = { sm: 'bodySmall', md: 'body', lg: 'h5' } as const;

export function ShareBranding({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const { typography } = useTheme2();
  const share = useShare();
  const logoDomain = share?.whiteLabel?.domainName || 'https://github.com/yashasg/maap';
  const logoName = share?.whiteLabel?.displayName || 'maap';
  const logoImage = share?.whiteLabel?.logoUrl;
  const height = LOGO_SIZE[size];

  return (
    <a
      href={logoDomain}
      target="_blank"
      rel="noopener"
      style={{ display: 'flex', alignItems: 'center', gap: 12, marginInlineStart: 12 }}
    >
      {logoImage ? (
        <img src={logoImage} alt="" style={{ height }} />
      ) : (
        <Logo width={16} height={16} aria-hidden />
      )}
      <strong style={{ fontSize: typography[TEXT_SIZE[size]].fontSize }}>{logoName}</strong>
    </a>
  );
}
