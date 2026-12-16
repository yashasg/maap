'use client';
import { useShare } from '@/components/hooks';
import { ShareBranding } from './ShareBranding';

export function ShareFooter() {
  const share = useShare();

  if (!share?.whiteLabel) {
    return null;
  }

  return (
    <footer
      style={{
        width: '100%',
        maxWidth: 1320,
        margin: '0 auto',
        paddingInline: 'clamp(12px, 3.125vw, 24px)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          borderTop: '1px solid var(--zen-border)',
          paddingBlock: 16,
        }}
      >
        <ShareBranding size="sm" />
      </div>
    </footer>
  );
}
