'use client';
import type { ReactNode } from 'react';
import { PageBody } from '@/components/common/PageBody';

export function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, margin: 8, width: '100%' }}>
      <PageBody>{children}</PageBody>
    </div>
  );
}
