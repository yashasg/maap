'use client';
import { usePathname, useRouter } from 'next/navigation';
import { type PropsWithChildren, useEffect } from 'react';
import { PageLoading } from '@/app/PageLoading';
import { useLoginQuery } from '@/components/hooks/queries/useLoginQuery';
import { LogoutPage } from '../logout/LogoutPage';
import { LoginForm } from './LoginForm';

export function LoginPageWrapper({ children }: PropsWithChildren) {
  const { user, isLoading } = useLoginQuery();
  const router = useRouter();

  useEffect(() => {
    if (user) {
      router.replace('/');
    }
  }, [user, router]);

  if (isLoading || user) {
    return <PageLoading />;
  }

  return (
    <main
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        minHeight: '100vh',
        paddingTop: '15vh',
      }}
    >
      {children}
    </main>
  );
}

export function LoginPage() {
  // The standalone server uses this static shell for the otherwise dynamic logout page.
  if (usePathname() === '/logout') return <LogoutPage />;
  return (
    <LoginPageWrapper>
      <LoginForm />
    </LoginPageWrapper>
  );
}
